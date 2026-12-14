import type { Db } from '@cella/org-db'
import type { Meetings, Open, Placed } from '../../ports/index.ts'

// The Meetings port over `meeting.meeting` and `meeting.item`.
export const postgres: Open = (tx: Db): Meetings => ({
  async taken(base) {
    const { rows } = await tx.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM meeting.meeting WHERE id = $1 OR id ~ ('^' || $1 || '-[0-9]+$')`,
      [base],
    )
    return rows[0].n
  },

  async schedule(id, circle, title, day, time, place, link) {
    const { rows } = await tx.query<{ circle: string; at: string }>(
      `INSERT INTO meeting.meeting (id, circle, title, at, place, link, scheduled)
       VALUES ($1, $2, $3, ($4 || ' ' || $5)::timestamp, $6, $7, cella.verdict_date())
       RETURNING circle, to_char(at, 'YYYY-MM-DD"T"HH24:MI') AS at`,
      [id, circle, title, day, time, place, link],
    )
    return rows[0]
  },

  async exists(meeting) {
    return Boolean((await tx.query('SELECT FROM meeting.meeting WHERE id = $1', [meeting])).rowCount)
  },

  async add(meeting, title, presenter, minutes) {
    const { rows } = await tx.query<Placed>(
      `INSERT INTO meeting.item (meeting, pos, title, presenter, minutes)
       SELECT $1, coalesce(max(pos), 0) + 1, $2, $3, $4 FROM meeting.item WHERE meeting = $1
       RETURNING id::text AS id, pos, title, presenter, minutes, circle`,
      [meeting, title, presenter, minutes],
    )
    return rows[0]
  },

  async positions(meeting, item) {
    const { rows } = await tx.query<{ pos: number }>('SELECT pos FROM meeting.item WHERE meeting = $1 AND id <> $2 ORDER BY pos, id', [meeting, item])
    return rows.map((r) => r.pos)
  },

  async place(meeting, item, pos) {
    const { rows } = await tx.query<{ circle: string }>('UPDATE meeting.item SET pos = $3 WHERE meeting = $1 AND id = $2 RETURNING circle', [meeting, item, pos])
    return rows[0]?.circle
  },

  async remove(meeting, item) {
    const { rows } = await tx.query<{ circle: string }>('DELETE FROM meeting.item WHERE meeting = $1 AND id = $2 RETURNING circle', [meeting, item])
    return rows[0]?.circle
  },

  async settle(meeting, status) {
    const { rows } = await tx.query<{ settled: string; circle: string }>(
      `UPDATE meeting.meeting SET status = $2, settled = cella.verdict_date()
       WHERE id = $1 RETURNING to_char(settled, 'YYYY-MM-DD') AS settled, circle`,
      [meeting, status],
    )
    return rows[0]
  },

  async minute(meeting) {
    const { rows } = await tx.query<{ minuted: string; circle: string }>(
      `UPDATE meeting.meeting SET minuted = coalesce(minuted, cella.verdict_date())
       WHERE id = $1 RETURNING to_char(minuted, 'YYYY-MM-DD') AS minuted, circle`,
      [meeting],
    )
    return rows[0]
  },

  async lock(meeting) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM meeting.meeting WHERE id = $1 FOR UPDATE`,
      [meeting],
    )
    return rows[0]?.replaced ?? ''
  },

  async body(meeting, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE meeting.meeting SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('meeting.meeting', 'id', id::text, body) AS snapshot`,
      [meeting, snapshot],
    )
    return rows[0]
  },
})
