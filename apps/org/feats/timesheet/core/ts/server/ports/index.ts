import type { Db } from '@cella/org-db'
import type { Correct, Log, Period } from '../../shared/models/timesheet.ts'

// What timesheet's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/timesheets.ts`, implements it.
export interface Timesheets {
  // Logs an entry in the circle it names, the root's where it names none,
  // and returns its id and its circle.
  log(input: Log): Promise<{ entry: string; circle: string }>
  // Lowers an entry's time to the minutes given, keeping it where it holds
  // less, and returns its member, its day and its owning circle, or null
  // where there is no such entry.
  correct(input: Correct): Promise<{ member: string; day: string; circle: string } | null>
  // Submits a member's month in a circle on the verdict date, keeping the
  // first day, and returns that day.
  submit(input: Period): Promise<string>
  // Approves a member's month in a circle by the approver on the verdict
  // date, and returns the day, empty where there is no such month.
  approve(input: Period, approver: string): Promise<string>
  // Locks an entry's row and returns the hash of its saved body, empty for
  // none.
  lock(entry: string): Promise<string>
  // Saves an entry's body and returns its owning circle and the snapshot as
  // the log keeps it, or null where there is no such entry.
  save(entry: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Timesheets
