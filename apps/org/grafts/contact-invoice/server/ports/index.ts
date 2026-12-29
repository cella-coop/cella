import type { Db } from '@cella/org-db'
import type { Billing } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// An invoice as contact-invoice's handler reads it, with its owning
// circle, which the guards read.
export interface Held {
  circle: string
  id: string
}

// What contact-invoice's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md,
// "Ports and drivers, laid out"). Its pg driver, `drivers/pg/billings.ts`, implements it.
export interface Billings {
  // Whether the connection it is opened on reads the invoice and the
  // contact: opened on the reader's, before the write's transaction, false
  // for an end there is none of or its reader cannot read.
  ends(invoice: string, contact: string): Promise<{ invoice: boolean; contact: boolean }>
  // Reads the invoice named, null where there is none, and its billing as
  // evolve holds it, null where it bills no contact, with who writes and
  // the verdict date.
  load(invoice: string): Promise<{ invoice: Held | null; billed: Billing | null; by: By }>
  // Writes the billing evolve left, moving the invoice from any contact
  // it billed: a link is confluent, the last one winning, so it checks no
  // version.
  append(next: Billing): Promise<void>
}

// Opens the port on a connection: on the reader's for the ends, which
// read as they do, and on the transaction a write hands its state for the
// rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Billings
