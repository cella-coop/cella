import type { Db } from '@cella/org-db'
import type { Charge } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// An invoice as invoice-project's handler reads it, with its owning
// circle, which the guards read.
export interface Held {
  circle: string
  id: string
}

// What invoice-project's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md,
// "Ports and drivers, laid out"). Its pg driver, `drivers/pg/charges.ts`, implements it.
export interface Charges {
  // Whether the connection it is opened on reads the invoice and the
  // project: opened on the reader's, before the write's transaction, false
  // for an end there is none of or its reader cannot read.
  ends(invoice: string, project: string): Promise<{ invoice: boolean; project: boolean }>
  // Reads the invoice named, null where there is none, and its charge as
  // evolve holds it, null where it charges no project, with who writes and
  // the verdict date.
  load(invoice: string): Promise<{ invoice: Held | null; charged: Charge | null; by: By }>
  // Writes the charge evolve left, moving the invoice from any project
  // it charged: a link is confluent, the last one winning, so it checks no
  // version.
  append(next: Charge): Promise<void>
}

// Opens the port on a connection: on the reader's for the ends, which
// read as they do, and on the transaction a write hands its state for the
// rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Charges
