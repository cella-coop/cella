import type { Db } from '@cella/org-db'
import { summaries } from '@cella/org-motion/api'
import type { OnMeeting, Sitting, Tabled } from '../../../shared/models/tabled.ts'

// The meetings asked, each one's items that table motions, numbered as
// its agenda reads, where each motion stands, and whether its agenda is
// open, one for each meeting, in their order: the tablings and the
// meetings one query each, and the motions' summaries read once for the
// call.
export async function onMeeting(db: Db, meetings: readonly string[]): Promise<OnMeeting[]> {
  const { rows } = await db.query<Tabled & { meeting: string }>(
    `SELECT t.meeting, i.id::text AS id, a.n, i.title, t.motion, d.title AS name, d.circle,
            to_char(d.deadline, 'YYYY-MM-DD') AS deadline, to_char(d.closed, 'YYYY-MM-DD') AS closed
     FROM meeting_motion.tabled t
     JOIN meeting.item i ON i.id = t.item
     JOIN (SELECT id, (row_number() OVER (PARTITION BY meeting ORDER BY pos, id))::int AS n FROM meeting.item WHERE meeting = ANY($1::text[])) a ON a.id = i.id
     JOIN motion.motion d ON d.id = t.motion
     WHERE t.meeting = ANY($1::text[]) ORDER BY t.meeting, a.n`,
    [meetings],
  )
  const open = await db.query<{ id: string; open: boolean }>(`SELECT id, status = 'scheduled' AS open FROM meeting.meeting WHERE id = ANY($1::text[])`, [meetings])
  const motions = await summaries(db)
  return meetings.map((m) => ({
    tabled: rows.filter((r) => r.meeting === m).map(({ meeting: _, ...t }) => t),
    motions,
    open: open.rows.find((r) => r.id === m)?.open ?? false,
  }))
}

// The meetings each motion asked is tabled at, the latest first, one
// list for each motion, in their order, read in one query.
export async function sittings(db: Db, motions: readonly string[]): Promise<Sitting[][]> {
  const { rows } = await db.query<Sitting & { motion: string }>(
    `SELECT DISTINCT t.motion, m.id AS meeting, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.status
     FROM meeting_motion.tabled t JOIN meeting.meeting m ON m.id = t.meeting
     JOIN meeting.item i ON i.id = t.item
     WHERE t.motion = ANY($1::text[]) ORDER BY at DESC`,
    [motions],
  )
  return motions.map((id) => rows.filter((r) => r.motion === id).map(({ motion: _, ...s }) => s))
}
