import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Log, Period } from '../../shared/models/timesheet.ts'

// What timesheet's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/timesheets.ts`, implements it.

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

export interface Timesheets {
  // Reserves the id an entry is logged under, names its circle, the one
  // it names or the root's, and reads the member's month of its day in
  // that circle as evolve holds it, none where there is none, with who
  // writes and the verdict date.
  claim(input: Log): Promise<{ entry: string; circle: string; state: Evolved; by: By }>
  // Reads an entry and its month as evolve holds them, as the connection
  // it is opened on reads: opened on the reader's, before the write's
  // transaction, null where there is no such entry or its reader cannot
  // read it.
  load(entry: string): Promise<Evolved | null>
  // Who writes and the verdict date, as the write's transaction reads them.
  by(): Promise<By>
  // Reads a member's month in a circle as evolve holds it, as the
  // connection it is opened on reads: opened on the reader's, none where
  // there is none or its reader cannot read it.
  month(period: Period): Promise<Evolved>
  // The member's entries of the month in the circle with time in them, as
  // the write's transaction reads the whole.
  entries(period: Period): Promise<number>
  // Writes the entries and months evolve left, each month only where it
  // is still as approved as `from` loaded it, none for one open,
  // submitted or not there, its version: a month `next` submitted is
  // made or keeps its first day and one it approved is approved by its
  // approver, an entry `next` added is inserted with the minutes given,
  // its trigger making its month where none is there, and an entry `next`
  // corrected is brought down to them. False where a version moved.
  append(next: Evolved, from: Evolved, minutes: number | null): Promise<boolean>
  // Locks an entry's row and returns the hash of its saved body, empty for
  // none.
  lock(entry: string): Promise<string>
  // Saves an entry's body and returns its owning circle and the snapshot as
  // the log keeps it, or null where there is no such entry.
  save(entry: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Timesheets
