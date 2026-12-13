import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'

// A line a distribution puts in the books, its cents as Postgres returns
// them.
export interface Row {
  account: string
  side: Line['side']
  cents: string
}

// What returns-transaction's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/books.ts`, implements it.
export interface Books {
  // The lines a distribution posts, `returns_transaction.lines`.
  lines(distribution: string): Promise<Row[]>
  // Links the entry recorded to the distribution it posts.
  link(distribution: string, entry: string): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Books
