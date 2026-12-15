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
// graft does and never by how a system does it (architecture.md,
// "Ports and drivers"). Its pg driver, `drivers/pg/charges.ts`, implements it.
export interface Charges {
  // Reads the invoice named, null where there is none, and its charge as
  // evolve holds it, null where it charges no project, with who writes and
  // the verdict date.
  load(invoice: string): Promise<{ invoice: Held | null; charged: Charge | null; by: By }>
  // Writes the charge evolve left, moving the invoice from any project
  // it charged: a link is confluent, the last one winning, so it checks no
  // version.
  append(next: Charge): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Charges
