import type { Db } from '@cella/org-db'
import type { Booking } from '../../../shared/models/evolve.ts'
import type { Bookings, By, OpenBookings } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Bookings port over `project_timesheet.booking`, on a write's
// transaction.
export const postgres: OpenBookings = (tx: Db): Bookings => ({
  async load(entry) {
    const { rows } = await tx.query<{ b: Booking | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT b.entry::text AS entry, b.project FROM project_timesheet.booking b WHERE b.entry = $1::bigint) r) AS b,
         ${by}`,
      [entry],
    )
    const { b, actor, today } = rows[0]
    return { booked: b, by: { actor, today } }
  },
  async append(next) {
    await tx.query('INSERT INTO project_timesheet.booking (entry, project) VALUES ($1, $2)', [next.entry, next.project])
  },
})
