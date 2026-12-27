import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// The write's verdict date and receipt, as the notary reads them.
export interface By {
  today: string
  receipt: number
}

// A document as a write loads it: the state evolve starts from, holding
// the document, its generated row and its binding version's adoption,
// and the version named, each where there is one; the binding version;
// and the named version's hash, the database's.
export interface Loaded {
  state: Evolved
  adopted: string | null
  hash: string | null
}

// What the database computed of what an append wrote: the digest of the
// update it appended and the hash of the version it saved, each null
// where it wrote none.
export interface Wrote {
  digest: string | null
  hash: string | null
}

// What document's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/documents.ts`, implements it.
export interface Documents {
  // Claims an id for a document in the circle given or the root's: the
  // state holding the document already under it, where one is, the
  // circle, and the verdict date and receipt.
  claim(id: string, circle: string | null): Promise<{ state: Evolved; circle: string; by: By }>
  // Loads the document named, or the version named and its document, as
  // evolve holds them, with its generated row and binding version, as
  // the connection it is opened on reads: opened on the reader's, before
  // the write's transaction, the state holds none of what its reader
  // cannot read.
  load(at: { document?: string; version?: string }): Promise<Loaded>
  // The verdict date and receipt, as the write's transaction reads them.
  by(): Promise<By>
  // Reserves the number the next update, comment or adoption is written
  // under.
  number(of: 'update' | 'comment' | 'adoption'): Promise<number>
  // The number after a document's last version, read in the write's
  // turn on the document.
  next(document: string): Promise<number>
  // Every update a document's draft holds, in receipt order.
  updates(document: string): Promise<Uint8Array[]>
  // Every update a document's draft holds, in receipt order, each with
  // its number.
  numbered(document: string): Promise<{ n: string; bytes: Uint8Array }[]>
  // The updates of a document's draft but those numbered, in receipt
  // order.
  since(document: string, seen: string[]): Promise<Uint8Array[]>
  // Holds a document until the transaction ends, so writes restating its
  // embeds, or numbering its versions, take turns.
  hold(document: string): Promise<void>
  // The kinds of record some slice keeps.
  kinds(): Promise<Set<string>>
  // A version's snapshot, or null where there is no such version.
  snapshot(version: string): Promise<Uint8Array | null>
  // The day a generation of a document reads from its binding version
  // and the day given, as `document.reads` gives it.
  reads(document: string, day: string): Promise<string | null>
  // Writes the rows `next` holds that `from` did not, under the numbers
  // they hold, and the embeds of each document it changed: a document
  // started, an update appended, a version saved, a comment made, its
  // text `text`, the value its commitment stands for, a generation and
  // an adoption, the adoption only where the document's binding version
  // is still `from`'s, its version. Null where it moved.
  append(next: Evolved, from: Loaded, text?: string): Promise<Wrote | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and for what an edit and a comment read before their write;
// on the transaction a write hands its state for the rest, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Documents
