import type { Db } from '@cella/org-db'
import type { Evolved, Personal } from '../../shared/models/evolve.ts'

// What contact's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/contacts.ts`, implements it.

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// A contact as it was loaded, and its version: what the append over it
// holds it still is.
export interface Loaded {
  contact: Evolved
  version: string
}

export interface Contacts {
  // Reads a contact as evolve holds it, each personal value it keeps a
  // commitment yet to be made, with its owning circle and its version,
  // and who writes and the verdict date; the contact null where there is
  // none.
  load(id: string): Promise<{ loaded: (Loaded & { circle: string }) | null; by: By }>
  // Writes the contact evolve left: an add, `from` null, inserted in the
  // assembly's circle; a write over one only where it is still at the
  // version it was loaded at, each field but a personal one set where
  // `next` changed it from `from`. A personal value is the command's own,
  // `values`, each one it names set to it. False where it changed no
  // row.
  append(next: Evolved, from: Loaded | null, values: Partial<Record<Personal, unknown>>): Promise<boolean>
  // The owning circle of a contact, null where there is no such contact.
  circle(id: string): Promise<string | null>
  // Locks a contact's row and returns the hash of its saved body, empty
  // for none.
  lock(contact: string): Promise<string>
  // Saves a contact's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such contact.
  save(contact: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Contacts
