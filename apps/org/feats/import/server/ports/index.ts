import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// What a run needs before evolve makes it: its number, reserved, its
// circle, the root's, and the write's verdict date.
export interface Claim {
  run: string
  circle: string
  today: string
}

// A run as its reader loads it: its id and its owning circle.
export interface Held {
  id: string
  circle: string
}

// What import's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/runs.ts`, implements it.
export interface Runs {
  // Reads a run's id and owning circle as the connection it is opened on
  // reads: opened on the reader's, before the write's transaction, null
  // where there is none or its reader cannot read it.
  load(run: string): Promise<Held | null>
  // Reserves a run's number and names its circle, with the verdict date.
  claim(): Promise<Claim>
  // Inserts the run evolve made, in the circle claimed. False where it
  // changed no row.
  append(next: Evolved, circle: string): Promise<boolean>
  // Locks a run's row and returns the hash of its saved body, empty for
  // none.
  lock(run: string): Promise<string>
  // Saves a run's body and returns its owning circle and the snapshot as
  // the log keeps it, or null where there is no such run.
  save(run: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Runs
