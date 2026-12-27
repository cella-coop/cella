import type { Db } from '@cella/org-db'
import type { Kept } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What document-meeting's write needs of storage, said by what the graft
// does and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/minuting.ts`, implements it.
export interface Minuting {
  // Reads the minutes a meeting keeps as evolve holds them, null before
  // they begin, and who writes on the verdict date.
  load(meeting: string): Promise<{ minutes: Kept | null; by: By }>
  // Writes the minutes evolve made.
  append(next: Kept): Promise<void>
}

// Opens the port on a write's transaction, so its statements run where
// the handler runs.
export type Open = (tx: Db) => Minuting
