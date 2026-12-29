import type { Db } from '@cella/org-db'
import type { Marked } from '../../shared/models/reading.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What document-membership's write needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/reading.ts`, implements it.
export interface Reading {
  // Whether the connection it is opened on reads the version: opened on
  // the reader's, before the write's transaction, false where there is
  // none or its reader cannot read it.
  reads(version: string): Promise<boolean>
  // Reads the circle of the version the command names, none where there
  // is no such version, the member's reading of it as evolve holds it,
  // null where they have not read it, and who writes on the verdict date.
  load(version: string, member: string): Promise<{ circle: string | undefined; read: Marked | null; by: By }>
  // Writes the reading evolve left, keeping one marked already: a
  // reading is confluent, so it checks no version.
  append(next: Marked): Promise<void>
}

// Opens the port on a connection: on the reader's for `reads`, which
// reads as they do, and on the transaction a write hands its state for
// the rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Reading
