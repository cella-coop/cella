import type { Db } from '@cella/org-db'

// What project-timesheet's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/bookings.ts`, implements it.
export interface Bookings {
  // Books a logged entry to a project.
  book(entry: string, project: string): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenBookings = (tx: Db) => Bookings
