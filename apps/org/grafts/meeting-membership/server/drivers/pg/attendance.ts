import type { Db } from '@cella/org-db'
import type { Attended, Mark } from '../../../shared/models/attendance.ts'

// The marks at the meetings asked, by member name, one list for each
// meeting, in their order, read in one query. Its marks read through
// core's `circle.linked`, each at a meeting its reader reads, so a member
// they cannot read is a Restricted row after those they read: its member,
// name and who marked it null, its status and day the mark's own.
export async function marks(db: Db, meetings: readonly string[]): Promise<Mark[][]> {
  const { rows } = await db.query<Mark & { meeting: string }>(
    `SELECT a.meeting, r.address AS member, CASE WHEN r.address IS NOT NULL THEN coalesce(mp.name, r.address) END AS name, a.status,
            to_char(a.marked, 'YYYY-MM-DD') AS marked, CASE WHEN r.address IS NOT NULL THEN a.by END AS by
     FROM circle.linked(NULL::meeting_membership.attendance) a JOIN meeting.calendar m ON m.id = a.meeting
     LEFT JOIN membership.roster r ON r.address = a.member LEFT JOIN person.person mp ON mp.address = r.address
     WHERE a.meeting = ANY($1::text[]) ORDER BY r.address IS NULL, name`,
    [meetings],
  )
  return meetings.map((id) => rows.filter((r) => r.meeting === id).map(({ meeting: _, ...m }) => m))
}

// How many were marked present at each meeting, counting what `marks`
// lists: a member its reader cannot read is one of them.
export const present = `SELECT meeting AS id, count(*)::int AS present FROM circle.linked(NULL::meeting_membership.attendance) WHERE status = 'present' GROUP BY meeting`

// The meetings each member asked was marked at, the latest first, one
// list for each member, in their order, read in one query. Its marks read
// through core's `circle.linked`, each of a member its reader reads, so a
// meeting they cannot read is a Restricted row after those they read: its
// id, title and time null, its status the mark's own.
export async function attended(db: Db, members: readonly string[]): Promise<Attended[][]> {
  const { rows } = await db.query<Attended & { member: string }>(
    `SELECT a.member, m.id AS meeting, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, a.status
     FROM circle.linked(NULL::meeting_membership.attendance) a JOIN membership.roster r ON r.address = a.member
     LEFT JOIN meeting.calendar m ON m.id = a.meeting
     WHERE a.member = ANY($1::text[]) ORDER BY m.at IS NULL, m.at DESC`,
    [members],
  )
  return members.map((id) => rows.filter((r) => r.member === id).map(({ member: _, ...a }) => a))
}
