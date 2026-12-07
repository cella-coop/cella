import type { Outcome } from '@cella/org-actions'
import { personal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Issue, Issued } from '../../shared/models/invoice.ts'
import type { Made, Open } from '../ports/index.ts'

const op = 'invoice:invoice:issue' satisfies keyof typeof actions

// Each handler reaches the database only through the Invoices port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

// What the log keeps of an invoice issued beyond its number and amounts,
// so its fold issues it again (`invoice.fold_issue`): its series, due
// day, label, the seller as it was kept and its lines as written,
// `priced`, apart from the request's lines it was priced from, each
// quantity and VAT rate as their text, since a payload holds no float.
type Kept = Made & { series: string; label: string }

// Spends the series' next number (`invoice.spend`) and issues the invoice
// on the verdict date, its amounts computed in SQL from its lines by the
// VAT core library's `priced`, as a bill's are, each line's VAT rate sent
// in hundredths of a percent, and the seller kept as the coop's particulars
// name it then (`invoice.seller`). The guards on the op decide: `invoice.numbered`, that the number follows the
// last with no gap; `invoice.identified`, that the invoice names its buyer,
// their address and its seller's mentions; and any graft's on the op.
// The payload names the invoice's circle, read from it, which the
// guards read.
export const issuing = (input: Issue, open: Open): Write<Issued> => {
  let kept: Kept | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const invoices = open(tx)
      const { issued, made } = await invoices.issue(input)
      kept = { series: input.series, due: made.due, label: input.label, seller: made.seller, priced: made.priced }
      const circle = await invoices.circle(issued.invoice)
      return { ...issued, ...(circle ? { circle } : {}) }
    },
    // The number, the amounts and what the fold issues again; the name and
    // address billed may be a person's, so the log keeps their commitments
    // and the vault their values.
    payload: (v) => ({
      invoice: v.invoice,
      issued: v.issued,
      currency: v.currency,
      net: v.net,
      vat: v.vat,
      total: v.total,
      ...kept,
      bill_to: personal('invoice.invoice.bill_to', v.invoice, input.bill_to),
      bill_address: personal('invoice.invoice.bill_address', v.invoice, input.bill_address ?? null),
      ...(v.circle ? { circle: v.circle } : {}),
    }),
  }
}

// Bounded on the series: at rung 1 the server's right never runs out, so it
// settles at once unless the number would leave a gap or be reused.
export async function issue(input: Issue, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Issued>> {
  return write(deps, issuing(input, open))
}
