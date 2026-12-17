import type { Db } from '@cella/org-db'
import { summaries } from '@cella/org-motion/api'
import type { OnMeeting, Sitting, Tabled } from '../../../shared/models/tabled.ts'

// The meetings asked, each one's items that table motions, numbered as
// its agenda reads, each to whoever reads the item
// (`meeting_motion.tabling`), and its motion resolved as the reader
// through the motion feat's own read: by its id, title, circle and where
// it stands, or none where they read it not, Restricted, its id never
// leaving this read; and whether its agenda is open, one for each
// meeting, in their order: the tablings and the meetings one query each,
// and the motions' summaries read once for the call.
export async function onMeeting(db: Db, meetings: readonly string[]): Promise<OnMeeting[]> {
  const { rows } = await db.query<{ meeting: string; id: string; n: number; title: string; motion: string }>(
    `SELECT asked.meeting, i.id::text AS id, a.n, i.title, t.motion
     FROM unnest($1::text[]) AS asked(meeting)
     CROSS JOIN LATERAL meeting_motion.tabling(asked.meeting) t
     JOIN meeting.agenda i ON i.id = t.item
     JOIN (SELECT id, (row_number() OVER (PARTITION BY meeting ORDER BY pos, id))::int AS n FROM meeting.agenda WHERE meeting = ANY($1::text[])) a ON a.id = i.id
     ORDER BY asked.meeting, a.n`,
    [meetings],
  )
  const open = await db.query<{ id: string; open: boolean }>(`SELECT id, status = 'scheduled' AS open FROM meeting.calendar WHERE id = ANY($1::text[])`, [meetings])
  const motions = await summaries(db)
  const read = new Map(motions.map((d) => [d.id, d]))
  const tabled = (m: string): Tabled[] =>
    rows
      .filter((r) => r.meeting === m)
      .map(({ meeting: _, motion, ...item }) => {
        const d = read.get(motion)
        return { ...item, motion: d ? { id: d.id, title: d.title, circle: d.circle, deadline: d.deadline, closed: d.closed } : null }
      })
  return meetings.map((m) => ({
    tabled: tabled(m),
    motions,
    open: open.rows.find((r) => r.id === m)?.open ?? false,
  }))
}

// The meetings each motion asked is tabled at, the latest first, each
// where its tabling reads, its item and its motion both, one list for
// each motion, in their order, read in one query.
export async function sittings(db: Db, motions: readonly string[]): Promise<Sitting[][]> {
  const { rows } = await db.query<Sitting & { motion: string }>(
    `SELECT DISTINCT t.motion, m.id AS meeting, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.status
     FROM meeting_motion.tabled t JOIN meeting.calendar m ON m.id = t.meeting
     JOIN meeting.agenda i ON i.id = t.item
     WHERE t.motion = ANY($1::text[]) ORDER BY at DESC`,
    [motions],
  )
  return motions.map((id) => rows.filter((r) => r.motion === id).map(({ motion: _, ...s }) => s))
}
