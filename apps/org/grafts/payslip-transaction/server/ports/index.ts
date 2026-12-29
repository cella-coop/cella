import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'
import type { Link } from '../../shared/models/evolve.ts'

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

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What payslip-transaction's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/books.ts`, implements it.
export interface Books {
  // Reads what a run's accrual or payment posts: its lines,
  // `payslip_transaction.lines`, and the entries the run's events posted
  // as evolve holds them, by entry, with who writes and the verdict date.
  load(month: string, event: 'accrual' | 'payment'): Promise<{ lines: Row[]; linked: Map<string, Link>; by: By }>
  // The lines the grafts above registered beside a payment's,
  // `payslip_transaction.added`.
  added(month: string): Promise<Added[]>
  // Writes the link evolve made, only where the run's event has none
  // still: false where another write linked it since the load.
  append(next: Link): Promise<boolean>
  // Each graft above keeps what it added to the entry,
  // `payslip_transaction.keep`, answering the personal figures it kept.
  keep(month: string, entry: string): Promise<Kept[]>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Books
