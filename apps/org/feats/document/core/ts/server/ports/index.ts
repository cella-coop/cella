import type { Db } from '@cella/org-db'
import type { Anchor, Fragment } from '@cella/org-body/models'
import type { Frontier } from '../../shared/models/document.ts'

// An update as the draft's log keeps it: its receipt, the digest the log
// commits to, its number in the document, its bytes, in hex, and its
// circle, its document's.
export interface Appended {
  receipt: string
  digest: string
  n: string
  update: string
  circle: string
}

// A version as it is saved: its id, its number in the document, the hash
// the database computed, its snapshot, in hex, and its circle, its
// document's.
export interface Kept {
  id: string
  n: number
  hash: string
  snapshot: string
  circle: string
}

// What document's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/documents.ts`, implements it.
export interface Documents {
  // Whether a document already holds the id.
  taken(id: string): Promise<boolean>
  // Starts a document under its id and title, in the circle given or the
  // root's, and returns its circle.
  start(id: string, title: string, circle: string | null): Promise<string>
  // Appends an update to a document's draft by its author, with a receipt
  // on the verdict date.
  append(document: string, author: string, bytes: Uint8Array): Promise<Appended>
  // Every update a document's draft holds, in receipt order.
  updates(document: string): Promise<Uint8Array[]>
  // Every update a document's draft holds, in receipt order, each with
  // its number.
  numbered(document: string): Promise<{ n: string; bytes: Uint8Array }[]>
  // The updates of a document's draft but those numbered, in receipt
  // order.
  since(document: string, seen: string[]): Promise<Uint8Array[]>
  // Holds a document until the transaction ends, so writes restating its
  // embeds take turns.
  hold(document: string): Promise<void>
  // The kinds of record some slice keeps.
  kinds(): Promise<Set<string>>
  // Sets a document's embeds, and returns whether there is such a
  // document.
  embeds(document: string, to: string[]): Promise<boolean>
  // Saves a version of a document on the verdict date, from its snapshot,
  // frontier and version vector.
  save(document: string, snapshot: Uint8Array, frontier: Frontier, vv: Record<string, number>): Promise<Kept>
  // A version's snapshot, or null where there is no such version.
  snapshot(version: string): Promise<Uint8Array | null>
  // Adds a comment on a version by its author on the verdict date, on
  // its quote and anchor or on the version as a whole, and returns its id
  // and its circle, its version's.
  comment(version: string, author: string, quote: string | null, anchor: Anchor | null, text: string): Promise<{ id: number; circle: string }>
  // Adopts a version of a document from its base, on the verdict date,
  // and returns the adoption and the version's hash.
  adopt(document: string, version: string, base: string | null): Promise<{ receipt: string; n: string; adopted: string; hash: string | null }>
  // A generated document's circle and template, or null for a document
  // not generated.
  generated(document: string): Promise<{ circle: string; template: Fragment[] } | null>
  // The day a generation of a document reads from its adopted version
  // and the day given, as `document.reads` gives it.
  reads(document: string, day: string): Promise<string | null>
  // Records that a version was generated citing a motion and a day.
  generation(document: string, version: string, motion: string, day: string): Promise<void>
  // Adopts a version of a document from the version adopted before it,
  // on the verdict date, and returns the adoption and its base.
  supersede(document: string, version: string): Promise<{ receipt: string; n: string; adopted: string; base: string | null }>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction; an edit and a comment
// open it on the database too, for what they read before their write.
export type Open = (tx: Db) => Documents
