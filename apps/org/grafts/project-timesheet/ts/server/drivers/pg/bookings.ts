import type { Db } from '@cella/org-db'
import type { Bookings, OpenBookings } from '../../ports/index.ts'

// The Bookings port over `project_timesheet.booking`, on a write's
// transaction.
export const postgres: OpenBookings = (tx: Db): Bookings => ({
  async book(entry, project) {
    await tx.query('INSERT INTO project_timesheet.booking (entry, project) VALUES ($1, $2)', [entry, project])
  },
})
