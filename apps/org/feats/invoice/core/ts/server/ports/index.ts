import type { Db } from '@cella/org-db'
import type { Issue, Issued, Paid, Payment } from '../../shared/models/invoice.ts'

// A line as an invoice was issued with it, priced: each quantity and VAT
// rate as its text, since a payload holds no float, its amounts in minor
// units.
export interface Priced {
  n: number
  description: string
  quantity: string
  unit_price: number
  amount: number
  vat_rate: string
}

// What an issue made beyond its number and amounts: its due day, filled in
// where the request named none, the seller as the coop's particulars named
// it then, and its lines as priced.
export interface Made {
  due: string
  seller: unknown
  priced: Priced[]
}

// What invoice's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/invoices.ts`, implements it.
export interface Invoices {
  // Spends the series' next number and issues the invoice and its lines
  // on the verdict date, its amounts computed from its lines, and returns
  // it as its entry keeps it, its figures in cents, with what it made.
  issue(input: Issue): Promise<{ issued: Issued; made: Made }>
  // Marks an invoice sent on the verdict date, keeping the first date, and
  // returns the day it was sent, or null where it is voided.
  send(invoice: string): Promise<string | null>
  // Records a payment against an invoice with a receipt, and returns it
  // with the invoice's currency and its receipt; a bank reference already
  // recorded for the invoice merges, and has no receipt of its own.
  receive(input: Payment): Promise<{ paid: Paid; currency: string | null; receipt: number | null }>
  // Voids an invoice on the verdict date for the reason given, and returns
  // the day, empty where there is no such invoice.
  void(invoice: string, reason: string): Promise<string>
  // The owning circle of an invoice, null where there is no such invoice.
  circle(invoice: string): Promise<string | null>
  // Locks an invoice's row and returns the hash of its saved body, empty
  // for none.
  lock(invoice: string): Promise<string>
  // Saves an invoice's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such invoice.
  save(invoice: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Invoices
