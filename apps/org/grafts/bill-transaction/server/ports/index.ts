import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'
import type { Link, Posts } from '../../shared/models/evolve.ts'

// A line a bill event puts in the books, its cents as Postgres returns
// them.
export interface Row {
  account: string
  side: Line['side']
  cents: string
}

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What bill-transaction's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/books.ts`, implements it.
export interface Books {
  // Reads what a bill's charge or payment posts: its lines,
  // `bill_transaction.lines`, and the entries its events posted as evolve
  // holds them, by entry, with who writes and the verdict date.
  load(bill: string, event: Posts): Promise<{ lines: Row[]; linked: Map<string, Link>; by: By }>
  // Writes the link evolve made, only where the bill's event has none
  // still: false where another write linked it since the load.
  append(next: Link): Promise<boolean>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Books
