import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// What a run needs before evolve makes it: its number, reserved, its
// circle, the root's, and the write's verdict date.
export interface Claim {
  run: string
  circle: string
  today: string
}

// What import's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/runs.ts`, implements it.
export interface Runs {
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

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Runs
