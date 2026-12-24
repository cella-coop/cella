import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { unstacked } from '@cella/org-vat'
import type { Issue, Issued, Rated } from '../../shared/models/invoice.ts'
import { actions } from '../../shared/models/commands.ts'
import type { Claim, Invoices, Open, Services, Taxing } from '../ports/index.ts'
import { decided, pending } from './decided.ts'

const op = 'invoice:invoice:issue' satisfies keyof typeof actions

// What the log keeps of an invoice issued beyond its number and amounts,
// so its fold issues it again (`invoice.fold_issue`): its series, due
// day, label, the seller as it was kept and its lines as written,
// `priced`, apart from the request's lines it was priced from, each
// quantity and VAT rate as their text, since a payload holds no float,
// and the sales tax read at its destination, where it was taxed there.
type Kept = Pick<Claim, 'due' | 'seller' | 'priced'> & { series: string; label: string; rated?: Rated }

// What an issue loads: the sales tax read at the destination it names, and
// the lines it falls on, or null where it names none.
type Loaded = { rated: Rated; taxing: Taxing } | null

const unserved = 'Leave the destination out and type each line\'s rate.'

// Refuses a levy stacked on a line the issue does not hold, one its
// jurisdiction does not stack, the one its database's record names, or one
// named twice on a line, as the VAT core library's `unstacked` reads
// them; then reads the sales tax at the destination an issue names,
// before its transaction, so none waits on the network (index.md, "Sales
// tax"): the lines it falls on, every line where it names none, each one
// the invoice holds, and nothing read where it names no line; the rate
// service the coop's data names and the verdict date, as the reader reads
// them; then the rate that service gives there, refused where the day it
// read it for is not the verdict date. Each refusal says what would fix
// it.
async function rating(input: Issue, port: Invoices, services: Services): Promise<Loaded> {
  if (input.stacked?.length) {
    const wrong = unstacked(input.stacked, input.lines.length, await port.levying())
    if (wrong) {
      throw refusal(wrong.reason, wrong.fix)
    }
  }
  const at = input.destination
  if (!at) {
    return null
  }
  const lines = at.taxed ?? input.lines.map((_, i) => i + 1)
  if (!lines.length) {
    return null
  }
  const stray = lines.find((n) => !Number.isInteger(n) || n < 1 || n > input.lines.length)
  if (stray !== undefined) {
    throw refusal(`no line ${stray} on this invoice, which has ${input.lines.length}`, 'Name the lines its sales tax falls on by their number, from 1.')
  }
  const { service, today } = await port.taxing()
  if (!service) {
    throw refusal('the coop\'s jurisdiction reads no sale\'s tax at its destination', unserved)
  }
  const driver = Object.hasOwn(services, service) ? services[service] : undefined
  if (!driver) {
    throw refusal(`this build serves no rate service ${service}`, unserved)
  }
  const { street, city, zip } = at
  const rated = await driver.rate({ street, city, zip }, today)
  if (rated.day !== today) {
    throw refusal(`the rate service read its rate for ${rated.day}, and the invoice issues on ${today}`, 'Issue it on the day the service reads, or leave the destination out and type each line\'s rate.')
  }
  return { rated, taxing: { lines, rate: rated.rate } }
}

// Issues the invoice on the verdict date: the load reads the sales tax at
// the destination it names, where it names one; inside the transaction a
// rate read for a day the verdict date has moved past is refused, and the
// claim spends the series' next number (`invoice.spend`), prices its
// lines by the VAT core library's `priced`, as a bill's are, each line's
// VAT rate sent in thousandths of a percent, or in hundredths by a line
// still sending only them, a taxed line's the rate read,
// and names the seller as the coop's
// particulars name it then (`invoice.seller`); the invoice is evolved
// from none, judged by the rules, then inserted with its lines. The
// guards on the op decide again: `invoice.numbered`, that the number
// follows the last with no gap; `invoice.identified`, that the invoice
// names its buyer, their address and its seller's mentions; and any
// graft's on the op. The payload names the invoice's circle, which the
// guards read.
export const issuing = (input: Issue, open: Open, services: Services = {}): Write<Issued, Loaded> => {
  let kept: Kept | null = null
  return {
    op,
    request: input,
    load: (db) => rating(input, open(db), services),
    state: async (tx, __, loaded) => {
      const port = open(tx)
      if (loaded) {
        const { today } = await port.by()
        if (today !== loaded.rated.day) {
          throw refusal(`the sales tax was read for ${loaded.rated.day}, and the invoice issues on ${today}`, 'Issue it again.')
        }
      }
      const { claim: c, by } = await port.claim(input, loaded?.taxing ?? null)
      const issued: Issued = { invoice: c.invoice, issued: by.today, currency: c.currency, net: c.net, vat: c.vat, total: c.total, circle: c.circle }
      const made: Kept = { series: input.series, due: c.due, label: input.label, seller: c.seller, priced: c.priced, ...(loaded ? { rated: loaded.rated } : {}) }
      const { circle: _, ...entry } = issued
      const next = decided(op, null, { ...entry, ...made, bill_to: pending, bill_address: input.bill_address == null ? null : pending }, by, c.next)
      if (!(await port.append(next, null, { bill_to: input.bill_to, bill_address: input.bill_address ?? null, priced: c.priced, rated: loaded?.rated ?? null }, c.circle))) {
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
export async function issue(items: readonly Issue[], deps: Deps, open: Open, o: { atomic?: boolean } = {}, services: Services = {}): Promise<Called<Issued>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => issuing(i, open, services)))
}
