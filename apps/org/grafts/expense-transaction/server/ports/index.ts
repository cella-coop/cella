import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'

// A line an expense event puts in the books, its cents as Postgres
// returns them.
export interface Row {
  account: string
  side: Line['side']
  cents: string
}

// What expense-transaction's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/books.ts`, implements it.
export interface Books {
  // The lines an expense's charge or reimbursement posts,
  // `expense_transaction.lines`.
  lines(expense: string, event: 'charge' | 'payment'): Promise<Row[]>
  // The currency the expense was claimed in.
  currency(expense: string): Promise<string>
  // Links the entry recorded to the expense and the event it posts.
  link(entry: string, expense: string, event: 'charge' | 'payment'): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Books
