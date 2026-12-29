import type { Db } from '@cella/org-db'
import type { Commission } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// A project as contact-project's handler reads it, with its owning
// circle, which the guards read.
export interface Held {
  circle: string
  id: string
}

// What contact-project's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md,
// "Ports and drivers, laid out"). Its pg driver, `drivers/pg/commissions.ts`, implements it.
export interface Commissions {
  // Whether the connection it is opened on reads the project and the
  // contact: opened on the reader's, before the write's transaction, false
  // for an end there is none of or its reader cannot read.
  ends(project: string, contact: string): Promise<{ project: boolean; contact: boolean }>
  // Reads the project named, null where there is none, and its commission
  // as evolve holds it, null where it is for no contact, with who writes
  // and the verdict date.
  load(project: string): Promise<{ project: Held | null; commissioned: Commission | null; by: By }>
  // Writes the commission evolve left, moving the project from any
  // contact it was for: a link is confluent, the last one winning, so it
  // checks no version.
  append(next: Commission): Promise<void>
}

// Opens the port on a connection: on the reader's for the ends, which
// read as they do, and on the transaction a write hands its state for the
// rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Commissions
