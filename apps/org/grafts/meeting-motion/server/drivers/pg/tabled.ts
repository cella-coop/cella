import type { Db } from '@cella/org-db'
import { summaries } from '@cella/org-motion/api'
import type { OnMeeting, Sitting, Tabled } from '../../../shared/models/tabled.ts'

// The meetings asked, each one's items that table motions, numbered as
// its agenda reads, each to whoever reads the item, read through core's
// `circle.linked`, and its motion resolved as the reader
// through the motion feat's own read: by its id, title, circle and where
// it stands, or none where they read it not, Restricted, its id never
// leaving this read; and whether its agenda is open, one for each
// meeting, in their order: the tablings and the meetings one query each,
// and the motions' summaries read once for the call.
export async function onMeeting(db: Db, meetings: readonly string[]): Promise<OnMeeting[]> {
  const { rows } = await db.query<{ meeting: string; id: string; n: number; title: string; motion: string }>(
    `SELECT asked.meeting, i.id::text AS id, a.n, i.title, t.motion
     FROM unnest($1::text[]) AS asked(meeting)
     JOIN circle.linked(NULL::meeting_motion.tabled) t ON t.meeting = asked.meeting
     JOIN meeting.agenda i ON i.id = t.item AND i.meeting = t.meeting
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

// The meetings each motion asked is tabled at, the latest first, one
// list for each motion, in their order, read in one query. Its tablings
// read through core's `circle.linked`, each of a motion its reader
// reads, so a meeting they cannot read is a Restricted row after those
// they read, every field null, one for each such meeting. An item is in
// its meeting's circle, so a reader of the meeting who finds no item of
// a tabling finds one removed, which shows nothing; one who cannot read
// the meeting cannot tell a removed item from one standing, and reads it
// as Restricted too.
export async function sittings(db: Db, motions: readonly string[]): Promise<Sitting[][]> {
  const { rows } = await db.query<Sitting & { motion: string }>(
    `SELECT DISTINCT ON (t.motion, m.at IS NULL, m.at, t.meeting) t.motion, m.id AS meeting, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.status
     FROM circle.linked(NULL::meeting_motion.tabled) t JOIN motion.docket d ON d.id = t.motion
     LEFT JOIN meeting.calendar m ON m.id = t.meeting
     WHERE t.motion = ANY($1::text[])
       AND (m.id IS NULL OR EXISTS (SELECT FROM meeting.agenda i WHERE i.id = t.item AND i.meeting = t.meeting))
     ORDER BY t.motion, m.at IS NULL, m.at DESC, t.meeting`,
    [motions],
  )
  return motions.map((id) => rows.filter((r) => r.motion === id).map(({ motion: _, ...s }) => s))
}
