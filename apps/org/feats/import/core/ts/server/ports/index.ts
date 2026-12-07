import type { Db } from '@cella/org-db'
import type { Line } from '../../shared/models/run.ts'

// A run to keep, counted, as its importer made it.
export interface Counted {
  kind: string
  name: string
  actor: string
  dry: boolean
  settled: number
  refused: number
  lines: Line[]
}

// What import's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/runs.ts`, implements it.
export interface Runs {
  // Records a run, on the verdict date, and returns its id and the
  // owning circle it was recorded in.
  record(run: Counted): Promise<{ id: string; circle: string }>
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
