import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import type { Issue, Issued } from '../../shared/models/invoice.ts'
import { actions } from '../../shared/models/commands.ts'
import type { Claim, Open } from '../ports/index.ts'
import { decided, pending } from './decided.ts'

const op = 'invoice:invoice:issue' satisfies keyof typeof actions

// What the log keeps of an invoice issued beyond its number and amounts,
// so its fold issues it again (`invoice.fold_issue`): its series, due
// day, label, the seller as it was kept and its lines as written,
// `priced`, apart from the request's lines it was priced from, each
// quantity and VAT rate as their text, since a payload holds no float.
type Kept = Pick<Claim, 'due' | 'seller' | 'priced'> & { series: string; label: string }

// Issues the invoice on the verdict date: the load spends the series'
// next number (`invoice.spend`), prices its lines by the VAT core
// library's `priced`, as a bill's are, each line's VAT rate sent in
// hundredths of a percent, and names the seller as the coop's
// particulars name it then (`invoice.seller`); the invoice is evolved
// from none, judged by the rules, then inserted with its lines. The
// guards on the op decide again: `invoice.numbered`, that the number
// follows the last with no gap; `invoice.identified`, that the invoice
// names its buyer, their address and its seller's mentions; and any
// graft's on the op. The payload names the invoice's circle, which the
// guards read.
export const issuing = (input: Issue, open: Open): Write<Issued> => {
  let kept: Kept | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { claim: c, by } = await port.claim(input)
      const issued: Issued = { invoice: c.invoice, issued: by.today, currency: c.currency, net: c.net, vat: c.vat, total: c.total, circle: c.circle }
      const made: Kept = { series: input.series, due: c.due, label: input.label, seller: c.seller, priced: c.priced }
      const { circle: _, ...entry } = issued
      const next = decided(op, null, { ...entry, ...made, bill_to: pending, bill_address: input.bill_address == null ? null : pending }, by, c.next)
      if (!(await port.append(next, null, { bill_to: input.bill_to, bill_address: input.bill_address ?? null, priced: c.priced }, c.circle))) {
        throw refusal(`${c.invoice} was not issued`)
      }
      kept = made
      return issued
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
// settles at once unless the number would leave a gap or be reused. Each
// invoice of a call stands alone: one refused rolls its number back, and
// the next item spends it.
export async function issue(items: readonly Issue[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Issued>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => issuing(i, open)))
}
