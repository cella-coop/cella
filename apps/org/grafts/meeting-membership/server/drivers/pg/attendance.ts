import type { Db } from '@cella/org-db'
import type { Attended, Mark } from '../../../shared/models/attendance.ts'

// The marks at the meetings asked, by member name, one list for each
// meeting, in their order, read in one query.
export async function marks(db: Db, meetings: readonly string[]): Promise<Mark[][]> {
  const { rows } = await db.query<Mark & { meeting: string }>(
    `SELECT a.meeting, a.member, coalesce(mp.name, a.member) AS name, a.status, to_char(a.marked, 'YYYY-MM-DD') AS marked, a.by
     FROM meeting_membership.attendance a LEFT JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = a.member
     WHERE a.meeting = ANY($1::text[]) ORDER BY name`,
    [meetings],
  )
  return meetings.map((id) => rows.filter((r) => r.meeting === id).map(({ meeting: _, ...m }) => m))
}

// How many were marked present at each meeting.
export const present = `SELECT meeting AS id, count(*)::int AS present FROM meeting_membership.attendance WHERE status = 'present' GROUP BY meeting`

// The meetings each member asked was marked at, the latest first, one
// list for each member, in their order, read in one query.
export async function attended(db: Db, members: readonly string[]): Promise<Attended[][]> {
  const { rows } = await db.query<Attended & { member: string }>(
    `SELECT a.member, a.meeting, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, a.status
     FROM meeting_membership.attendance a JOIN meeting.calendar m ON m.id = a.meeting
     WHERE a.member = ANY($1::text[]) ORDER BY m.at DESC`,
    [members],
  )
  return members.map((id) => rows.filter((r) => r.member === id).map(({ member: _, ...a }) => a))
}
