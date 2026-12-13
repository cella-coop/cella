import type { Db } from '@cella/org-db'
import type { Marking, Open } from '../../ports/index.ts'

// The Marking port over the meeting feat's meetings and
// `meeting_membership.attendance`.
export const postgres: Open = (tx: Db): Marking => ({
  async mark(meeting, member, status, by) {
    await tx.query(
      `INSERT INTO meeting_membership.attendance (meeting, member, status, marked, by)
       VALUES ($1, $2, $3, cella.verdict_date(), $4)
       ON CONFLICT (meeting, member) DO UPDATE SET status = excluded.status, marked = excluded.marked, by = excluded.by`,
      [meeting, member, status, by],
    )
  },

  async circleOf(meeting) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM meeting.meeting WHERE id = $1', [meeting])
    return rows[0]?.circle
  },
})
