import type { Db } from '@cella/org-db'

// The fields a write may set on a contact; nothing else reaches storage.
export type Column = 'kind' | 'name' | 'form' | 'email' | 'phone' | 'address' | 'parent' | 'tags' | 'client' | 'archived'

// What contact's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/contacts.ts`, implements it.
export interface Contacts {
  // Adds a contact of a kind: a person by their core person's address, a
  // company by its own name.
  add(id: string, kind: string, person: string | null, name: string | null): Promise<void>
  // Sets each given field of a contact to its value, and returns whether
  // there is such a contact.
  set(id: string, fields: [Column, unknown][]): Promise<boolean>
  // The owning circle of a contact, null where there is no such contact.
  circle(id: string): Promise<string | null>
  // The address of a contact's core person, null for a company or where
  // there is no such contact.
  person(id: string): Promise<string | null>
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
