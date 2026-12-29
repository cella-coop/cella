import type { Db } from '@cella/org-db'
import type { Tabling as Tabled } from '../../shared/models/evolve.ts'

// What meeting-motion's write needs of storage, said by what the graft
// does and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/tabling.ts`, implements it.
export interface Tabling {
  // Whether the connection it is opened on reads the motion: opened on
  // the reader's, before the write's transaction, false where there is
  // no such motion or its reader cannot read it.
  reads(motion: string): Promise<boolean>
  // Writes the tabling evolve made of a new item.
  append(next: Tabled): Promise<void>
}

// Opens the port on a connection: on the reader's for `reads`, which
// reads as they do, and on the transaction a write hands its state for
// the tabling, so it runs where the handler runs.
export type Open = (tx: Db) => Tabling
