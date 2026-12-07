import type { Db } from '@cella/org-db'
import type { Save } from '../../shared/models/report.ts'

// What report's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/reports.ts`, implements it.
export interface Reports {
  // Saves the actor's custom report on the verdict date, or saves it
  // again over their own; a built-in report or another member's keeps
  // its row. Returns the owning circle of the report under its id, as
  // the save leaves it, null where it left none.
  save(input: Save, actor: string): Promise<string | null>
  // Locks a report's row and returns the hash of its saved body, empty
  // for none.
  lock(report: string): Promise<string>
  // Saves a report's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such report.
  body(report: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Reports
