import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'

// A line an invoice event puts in the books, its cents as Postgres
// returns them.
export interface Row {
  account: string
  side: Line['side']
  cents: string
}

// What invoice-transaction's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/books.ts`, implements it.
export interface Books {
  // The lines an invoice's issue or void posts, `invoice_transaction.lines`.
  lines(invoice: string, event: 'issue' | 'void'): Promise<Row[]>
  // The lines a payment posts, `invoice_transaction.payment_lines`.
  payment(payment: number | null): Promise<Row[]>
  // The currency the invoice is issued in.
  currency(invoice: string): Promise<string>
  // Links the entry recorded to the invoice, the event it posts and, for
  // a payment, the payment.
  link(entry: string, invoice: string, event: 'issue' | 'payment' | 'void', payment: number | null): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Books
