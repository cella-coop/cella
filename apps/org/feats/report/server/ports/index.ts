import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// What report's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/reports.ts`, implements it.

// A report as it was loaded, its version and its owning circle: what the
// append over it holds it still is.
export interface Loaded {
  report: Evolved
  version: string
  circle: string
}

export interface Reports {
  // Reads a member's report under an id as evolve holds it, with its
  // version and circle, as the connection it is opened on reads: opened on
  // the reader's, before the write's transaction, null where there is none
  // or its reader cannot read it.
  load(id: string): Promise<Loaded | null>
  // Whether the feat draws a report under an id itself, and the write's
  // verdict date, as the write's transaction reads them.
  by(id: string): Promise<{ drawn: boolean; today: string }>
  // Writes the report a save evolved: one from none, `from` null,
  // inserted only where no report holds its id still; one saved again,
  // its title, caption, definition and day, only where it is still at the
  // version it was loaded at. Returns its owning circle as the append
  // leaves it, null where it changed no row.
  append(next: Evolved, from: Loaded | null): Promise<string | null>
  // Locks a report's row and returns the hash of its saved body, empty
  // for none.
  lock(report: string): Promise<string>
  // Saves a report's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such report.
  body(report: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Reports
