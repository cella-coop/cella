import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'

// A line a run's event puts in the books, its cents as Postgres returns
// them, with the run's last day.
export interface Row {
  account: string
  side: Line['side']
  cents: string
  day: string
}

// A line a graft above registered beside a payment's, naming whose
// figure it is where it is a person's, and the graft that added it.
export interface Added {
  account: string
  side: Line['side']
  cents: string
  person: string | null
  owner: string
}

// A personal figure a graft above kept of a payment's lines, by its
// personal column and its subject, its cents as Postgres returns them.
export interface Kept {
  field: string
  subject: string
  cents: string
}

// What payslip-transaction's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/books.ts`, implements it.
export interface Books {
  // The lines a run's accrual or payment posts, `payslip_transaction.lines`.
  lines(month: string, event: 'accrual' | 'payment'): Promise<Row[]>
  // The lines the grafts above registered beside a payment's,
  // `payslip_transaction.added`.
  added(month: string): Promise<Added[]>
  // Links the entry recorded to the run and the event it posts.
  link(entry: string, month: string, event: 'accrual' | 'payment'): Promise<void>
  // Each graft above keeps what it added to the entry,
  // `payslip_transaction.keep`, answering the personal figures it kept.
  keep(month: string, entry: string): Promise<Kept[]>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Books
