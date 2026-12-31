import type { Tone } from '@cella/org-ui'
import type { Line, Stacked, Taxed } from '@cella/org-vat'

export type Standing = 'unpaid' | 'partial' | 'paid' | 'overpaid' | 'voided'

// An invoice's standing, read as a reader does: overdue past its state
// where it is, else its own.
export type Overall = Standing | 'overdue'
export const standing = (i: Pick<Listed, 'overdue' | 'state'>): Overall => (i.overdue ? 'overdue' : i.state)

// Each standing's tone: paid positive, voided at rest, overdue and
// overpaid both want attention, unpaid and partial accent until paid.
export const standingTone: Record<Overall, Tone> = { overdue: 'warning', unpaid: 'accent', partial: 'accent', paid: 'positive', overpaid: 'warning', voided: 'neutral' }

// An invoice as the feat lists it, amounts in cents, its standing read
// from its payments by `invoice.standing`.
export interface Listed {
  id: string
  issued: string
  due: string
  bill_to: string
  label: string
  // The currency its amounts are in, as minor units.
  currency: string
  total: number
  paid: number
  owed: number
  credit: number
  state: Standing
  overdue: boolean
  sent: string | null
  voided: string | null
}

export interface Lined {
  id: string
  n: number
  description: string
  quantity: string
  unit_price: number
  amount: number
  vat_rate: string
  // Each levy stacked on its VAT, by its key, and its rate in percent.
  stacked: { levy: string; rate: string }[]
}

// An invoice's tax of one levy, in minor units: its VAT, `vat`, or a levy
// its jurisdiction stacks on it, by its key, with the name it prints.
export interface Levied {
  levy: string
  name: string
  tax: number
}

export interface Received {
  id: string
  receipt: number
  at: string
  amount: number
  method: string
  reference: string
}

// The sales tax a rate service gave an invoice taxed at its destination:
// the service, by its driver's name, the jurisdiction it named and its own
// code for it, the rate in percent as an exact decimal (`9.375`), and the
// day it was read for (index.md, "Sales tax").
export interface Rated {
  service: string
  jurisdiction: string
  code: string
  rate: string
  day: string
}

// Where a sale is delivered, as a rate service reads it, and the lines its
// sales tax falls on, by their number from 1, every line where it names
// none. Never kept: it may be a person's address.
export interface Destination {
  street: string
  city: string
  zip: string
  taxed?: number[]
}

export interface Detail extends Listed {
  series: string
  number: number
  // The address billed, its lines separated by newlines, as issued; null
  // on an invoice issued before it was kept.
  bill_address: string | null
  net: number
  vat: number | null
  reason: string | null
  lines: Lined[]
  // Its tax by levy, the VAT first, then each levy stacked on it.
  levied: Levied[]
  payments: Received[]
  // The sales tax read at its destination, null where it was not taxed so.
  rated: Rated | null
}

// What issuing a new invoice offers: the series and their next numbers,
// and the names already billed.
export interface Issuing {
  series: { name: string; next: number }[]
  billed: string[]
  // Whether the coop's data names a rate service, so an issue may name
  // the sale's destination and tax its lines there.
  destination: boolean
  // The levies the coop's jurisdiction taxes a line with, the VAT first,
  // each by its key, the name a form labels it by and its standard rate.
  levies: { levy: string; name: string; standard: string }[]
}

export interface Issue {
  series: string
  bill_to: string
  // The address billed, its lines separated by newlines: a mandatory
  // mention, so `invoice.identified` refuses an issue where it is blank.
  bill_address: string
  label: string
  // YYYY-MM-DD; thirty days after issue when absent.
  due?: string
  lines: Line[]
  // Each levy its jurisdiction stacks on a line's VAT that the line bears,
  // Quebec's QST beside the GST, by the line's number from 1; a line bears
  // none it is not named for.
  stacked?: Stacked[]
  // Where the sale is delivered, which taxes the lines it names at the
  // rate the coop's rate service gives there; none where the coop's data
  // names no service.
  destination?: Destination
}

// The invoice as issued: its currency, and its amounts in that currency's
// minor units.
export interface Issued {
  invoice: string
  issued: string
  currency: string
  net: number
  vat: number | null
  total: number
  // The invoice's owning circle, read from it.
  circle?: string
}

export interface Send {
  invoice: string
  // The receiver's Peppol participant, `0192:987654321`, where the invoice
  // is delivered over Peppol (index.md, "Delivery").
  peppol?: string
}

// The delivery over Peppol a send asks, as its entry keeps it (index.md,
// "Delivery"): the access point that delivers it, by its driver's name,
// the receiver, the profile it travels under and the message's key. Its
// receipt is `deliver`'s, once the send has committed.
export interface Delivering {
  access: string
  to: string
  profile: 'bis' | 'ehf'
  key: string
}

export interface Sent {
  invoice: string
  // Null when the invoice was voided: a voided invoice is not sent.
  sent: string | null
  // The invoice's owning circle, read from it.
  circle: string
  // The delivery its entry asks, where the send named a receiver whose
  // message holds no receipt yet.
  delivering?: Delivering
  // Its message's receipt, the moment the receiver's access point
  // acknowledged it: delivered once the send committed, or the one it
  // already held, so it is not delivered again.
  delivered?: string
  // Why the delivery its entry asked holds no receipt, in the access
  // point's words: the send stands, its delivery pending, and sending it
  // again delivers it.
  pending?: string
}

// What a receipt of a send's message names: the invoice and the
// message's key. The moment the receiver's access point acknowledged it
// is the access point's word, read from it, never the caller's.
export interface Deliver {
  invoice: string
  key: string
}

// A receipt as `deliver` answers it: the first one recorded under its
// key, to the second, and the invoice's owning circle, read from it. Its
// entry keeps the receipt as it was asked.
export interface Delivered {
  invoice: string
  key: string
  at: string
  circle: string
}

export interface Payment {
  invoice: string
  // YYYY-MM-DD, the day the bank received it.
  at: string
  // In minor units of its currency.
  amount: number
  // Its currency, which must be its invoice's; the invoice's where it
  // names none.
  currency?: string | null
  method?: string
  // The bank's reference: the same one recorded twice is one payment.
  reference: string
}

export interface Paid {
  invoice: string
  payment: number
  at: string
  // True when the reference was already recorded: nothing new was paid.
  merged: boolean
  // The invoice's owning circle, read from it.
  circle?: string
}

export interface Void {
  invoice: string
  reason: string
}

export interface Voided {
  invoice: string
  voided: string
  // The invoice's owning circle, read from it.
  circle: string
}

// The seller as an invoice names it (code de commerce, art. R123-237):
// the coop's particulars, its legal name and beside it, kept with the
// invoice when it issues (`invoice.seller`); a value they mark none of is
// null and not printed, and `invoice.identified` issues no invoice
// without any but the capital, and the VAT number where no line carries
// VAT. Its QST registration number is kept only where the particulars
// mark one, and asked where a line carries the QST.
export interface Seller {
  name: string | null
  form: string | null
  capital: string | null
  siren: string | null
  rcs: string | null
  vat: string | null
  qst?: string | null
  seat: string | null
}

// What an invoice's PDF prints: the invoice as issued, its VAT by rate
// and its seller. Payments are not printed: the invoice is what was
// issued, and a payment is a fact about it.
export interface Printed {
  invoice: Detail
  // Its tax by levy and rate, the VAT first, each levy with the name it
  // prints.
  taxed: (Taxed & { name: string })[]
  seller: Seller
  // The name each of the seller's registration numbers prints under, by
  // its particular's key, as the jurisdiction's data names it
  // (`numbers`): in Quebec "GST/HST registration number" and "QST
  // registration number".
  numbers: Partial<Record<'vat' | 'qst', string>>
}
