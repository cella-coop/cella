import type { Db } from '@cella/org-db'
import type { Class, Store } from '../../shared/models/blob.ts'

// What blob's writes need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its one driver, Postgres's, `drivers/pg/blobs.ts`, keeps the bytes in
// `blob.blob`; an object store would be another driver of it.
export interface Blobs {
  // Stores a blob uploaded by the actor on the verdict date, and returns
  // its id and the BLAKE3 of its bytes, in hex, which the database
  // computes.
  store(input: Store, actor: string): Promise<{ id: string; hash: string }>
  // Ties a blob to a record, by its Ref, in the record's circle, and
  // returns the attachment's id.
  attach(blob: string, record: string, circle: string): Promise<string>
  // What the feat keeping a record, by its Ref, says of attaching to it:
  // its owning circle, the class its attachments ride on and the person
  // it concerns, none for the coop's own; null for a record of a kind
  // that takes no attachments, or none there is.
  host(record: string): Promise<{ circle: string; class: Class; subject: string | null } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Blobs
