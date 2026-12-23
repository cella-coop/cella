import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Destination, Issue, Paid, Payment, Rated, Seller } from '../../shared/models/invoice.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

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

// What an issue needs before evolve makes it: its number, spent from its
// series, as its id and in itself, and the number its series issues next;
// its circle, the root's, and its currency, the coop's base; its due day,
// filled in where the request named none; the seller as the coop's
// particulars name it then; its lines as priced and the amounts they come
// to, in minor units.
export interface Claim {
  invoice: string
  number: number
  next: number
  circle: string
  currency: string
  due: string
  seller: Seller
  net: number
  vat: number | null
  total: number
  priced: Priced[]
}

// A sale's tax as an issue charges it at its destination: the lines it
// falls on, by their number from 1, and the rate read for them, in percent
// as an exact decimal (`9.375`).
export interface Taxing {
  lines: number[]
  rate: string
}

// An invoice's version: an invoice has no status, so the days it was
// loaded sent and voided on, the two columns a send or a void changes.
export type Version = Pick<Evolved, 'sent' | 'voided'>

// What an issue inserts beside what evolve holds: the name and address
// billed, whose commitments the log keeps, and its lines as priced. A
// void's reason, the same.
export interface Words {
  bill_to?: string
  bill_address?: string | null
  priced?: Priced[]
  rated?: Rated | null
  reason?: string
}

// What invoice's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/invoices.ts`, implements it.
export interface Invoices {
  // The rate service the build's data names, by its driver's name, null
  // where it names none, and the verdict date, as the connection reads
  // them.
  taxing(): Promise<{ service: string | null; today: string }>
  // Spends the series' next number, prices an issue from its lines, those
  // `taxed` names at the rate read, and names its seller, circle and
  // currency, with who writes and the verdict date.
  claim(input: Issue, taxed?: Taxing | null): Promise<{ claim: Claim; by: By }>
  // Reads an invoice as evolve holds it, its personal values unread, and
  // its owning circle, as the connection it is opened on reads: opened on
  // the reader's, before the write's transaction, null where there is none
  // or its reader cannot read it.
  load(invoice: string): Promise<{ invoice: Evolved; circle: string } | null>
  // Who writes and the verdict date, as the write's transaction reads them.
  by(): Promise<By>
  // Writes the invoice evolve left: an issue, `from` null, inserted in
  // `circle` with its lines as priced and the sales tax read; a send or a void only where the
  // invoice is still in `from`, the version it was loaded in. False where
  // it changed no row.
  append(next: Evolved, from: Version | null, words: Words, circle?: string): Promise<boolean>
  // Records a payment against an invoice with a receipt, and returns it
  // with its receipt; a bank reference already recorded for the invoice
  // merges, and has no receipt of its own.
  receive(input: Payment): Promise<{ paid: Paid; receipt: number | null }>
  // Locks an invoice's row and returns the hash of its saved body, empty
  // for none.
  lock(invoice: string): Promise<string>
  // Saves an invoice's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such invoice.
  save(invoice: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// What an issue needs of a rate service (index.md, "Sales tax"): the rate
// in force at a sale's destination, with the jurisdiction the service
// names there and the day it read the rate for, the day asked where the
// service takes one and its own where it does not, or a refusal saying
// what would fix it. Its drivers,
// `drivers/cdtfa/` and `drivers/given/`, implement it.
export interface Rates {
  rate(at: Destination, day: string): Promise<Rated>
}

// The rate services a build binds, by their drivers' names, as the coop's
// data names them.
export type Services = Readonly<Record<string, Rates>>

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Invoices
