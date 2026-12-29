import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What meeting's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/meetings.ts`, implements it.
export interface Meetings {
  // How many meetings of a circle a day already holds, under its base id
  // or numbered after it, whether the circle, named by its id, is one
  // there is, with who writes and the verdict date.
  claim(base: string, circle: string): Promise<{ taken: number; known: boolean; by: By }>
  // Reads a meeting as evolve holds it, with its agenda, each presenter
  // left uncommitted, and who writes and the verdict date; the meeting
  // null where there is none.
  load(meeting: string): Promise<{ meeting: Evolved | null; by: By }>
  // A meeting's circle, as the connection the port is opened on reads it:
  // opened on the reader's, before the write's transaction, null where
  // there is none or its reader cannot read it.
  read(meeting: string): Promise<{ circle: string } | null>
  // An item's circle, its meeting's, read as `read` reads, null where the
  // meeting has no such item or its reader cannot read it.
  item(meeting: string, item: number): Promise<{ circle: string } | null>
  // Reserves the number of an item an add will put on an agenda.
  reserve(): Promise<number>
  // Writes what evolve changed from `from` to `next`: a schedule, `from`
  // null, inserted; a hold or a cancel only where the meeting is still
  // scheduled; minutes begun, the first day standing; and each item
  // added, with its presenter as `presenters` names it by its number,
  // moved or removed. False where one of them changed no row.
  append(next: Evolved, from: Evolved | null, presenters?: Record<number, string>): Promise<boolean>
  // Locks a meeting's row and returns the hash of its saved body, empty
  // where it has none or there is no such meeting.
  lock(meeting: string): Promise<string>
  // Saves a meeting's body and returns its circle and the snapshot the
  // log keeps, none where there is no such meeting.
  body(meeting: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | undefined>
}

// Opens the port on a connection: on the reader's for a read, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Meetings
