import type { Db } from '@cella/org-db'
import type { Status } from '../../../shared/models/attendance.ts'
import type { Marking, Open } from '../../ports/index.ts'

// Who writes is read as the write's transaction holds it (`write` sets
// it; the notary's `cella.actor()` names them only as it judges).
// The Marking port over the meeting feat's `meeting.calendar` and
// `meeting_membership.attendance`.
export const postgres: Open = (tx: Db): Marking => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so one they cannot read is none.
  async reads(meeting) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM meeting.readable WHERE id = $1) AS reads', [meeting])
    return rows[0].reads
  },

  async load(meeting, member) {
    const { rows } = await tx.query<{ circle: string | null; status: string | null; settled: string | null; mark: Status | null; marked: string | null; by: string | null; actor: string; today: string }>(
      `SELECT m.circle, m.status, to_char(m.settled, 'YYYY-MM-DD') AS settled,
         a.status AS mark, to_char(a.marked, 'YYYY-MM-DD') AS marked, a.by,
         current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today
       FROM (SELECT 1) one
       LEFT JOIN meeting.calendar m ON m.id = $1
       LEFT JOIN meeting_membership.attendance a ON a.meeting = $1 AND a.member = $2`,
      [meeting, member],
    )
    const r = rows[0]
    return {
      meeting: r.circle === null ? undefined : { id: meeting, circle: r.circle, status: r.status!, settled: r.settled },
      mark: r.mark === null ? null : { meeting, member, status: r.mark, marked: r.marked, by: r.by },
      by: { actor: r.actor, today: r.today },
    }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO meeting_membership.attendance (meeting, member, status, marked, by)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (meeting, member) DO UPDATE SET status = excluded.status, marked = excluded.marked, by = excluded.by`,
      [next.meeting, next.member, next.status, next.marked, next.by],
    )
  },
})
