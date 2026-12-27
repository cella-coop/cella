import type { Db } from '@cella/org-db'
import type { Booking } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What project-timesheet's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/bookings.ts`, implements it.
export interface Bookings {
  // Reads the entry's booking as evolve holds it, null where it is booked
  // to none, with who writes and the verdict date.
  load(entry: string): Promise<{ booked: Booking | null; by: By }>
  // Writes the booking evolve made: an entry is booked once, as it is
  // logged, so it checks no version.
  append(next: Booking): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type OpenBookings = (tx: Db) => Bookings
