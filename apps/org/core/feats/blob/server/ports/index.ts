import type { Db } from '@cella/org-db'
import type { Class } from '../../shared/models/blob.ts'
import type { AttachmentRow, BlobRow } from '../../shared/models/evolve.ts'

// What a store needs before evolve makes its blob: its number, reserved,
// the BLAKE3 of its bytes, in hex, which the database computes, and the
// write's verdict date.
export interface Claim {
  blob: string
  hash: string
  today: string
}

// What an attach needs before evolve makes its attachment: its number,
// reserved, and the kind of the record it names if an attachments socket
// plugs it, null where none does.
export interface Reserved {
  attachment: string
  socket: string | null
}

// What blob's writes need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its one driver, Postgres's, `drivers/pg/blobs.ts`, keeps the bytes in
// `blob.blob`; an object store would be another driver of it.
export interface Blobs {
  // Reserves a blob's number, with the BLAKE3 of its bytes and the
  // verdict date.
  claim(bytes: Uint8Array): Promise<Claim>
  // Inserts the blob evolve made, with the name and bytes it was given,
  // which a personal blob's row holds as their commitments. False where it
  // changed no row.
  store(next: BlobRow, given: { name: string; bytes: Uint8Array }): Promise<boolean>
  // Reserves an attachment's number, with the attachments socket of the
  // record's kind.
  reserve(record: string): Promise<Reserved>
  // Inserts the attachment evolve made. False where it changed no row.
  attach(next: AttachmentRow): Promise<boolean>
  // What the feat keeping a record, by its Ref, says of attaching to it:
  // its owning circle, the class its attachments ride on and the person
  // it concerns, none for the coop's own, as the connection it is opened
  // on reads; null for a record of a kind that takes no attachments, or
  // none there is, or, opened on the reader's, one its reader cannot read.
  host(record: string): Promise<{ circle: string; class: Class; subject: string | null } | null>
}

// Opens the port on a connection: on the reader's for an attach's load,
// which reads as they do, and on the transaction a write hands its state
// for the rest, so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Blobs
