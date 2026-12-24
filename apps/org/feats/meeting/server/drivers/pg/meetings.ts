import type { Db } from '@cella/org-db'
import type { Agendum, Evolved } from '../../../shared/models/evolve.ts'
import type { By, Meetings, Open } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// A meeting's columns as evolve holds them, but its agenda.
const columns = `m.id, m.circle, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.place, m.link,
  to_char(m.scheduled, 'YYYY-MM-DD') AS scheduled, m.status, to_char(m.settled, 'YYYY-MM-DD') AS settled,
  to_char(m.minuted, 'YYYY-MM-DD') AS minuted`

type Loaded = Omit<Evolved, 'agenda' | 'struck'> & { agenda: Omit<Agendum, 'presenter'>[] }

// The Meetings port over `meeting.meeting` and `meeting.item`, on the
// reader's connection for a read and on a write's transaction for the
// rest.
export const postgres: Open = (tx: Db): Meetings => ({
  async claim(base, circle) {
    const { rows } = await tx.query<{ taken: number; known: boolean } & By>(
      `SELECT (SELECT count(*)::int FROM meeting.meeting WHERE id = $1 OR id ~ ('^' || $1 || '-[0-9]+$')) AS taken,
         EXISTS (SELECT FROM circle.circle WHERE id = $2) AS known, ${by}`,
      [base, circle],
    )
    const { taken, known, actor, today } = rows[0]
    return { taken, known, by: { actor, today } }
  },

  async load(meeting) {
    const { rows } = await tx.query<{ m: Loaded | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (
         SELECT ${columns},
           coalesce((SELECT json_agg(json_build_object('id', i.id, 'circle', i.circle, 'pos', i.pos, 'title', i.title, 'minutes', i.minutes) ORDER BY i.pos, i.id)
                     FROM meeting.item i WHERE i.meeting = m.id), '[]') AS agenda
         FROM meeting.meeting m WHERE m.id = $1) r) AS m, ${by}`,
      [meeting],
    )
    const { m, actor, today } = rows[0]
    const uncommitted = { commitment: null, n: 0 }
    return {
      meeting: m && { ...m, agenda: m.agenda.map((i) => ({ ...i, id: Number(i.id), presenter: uncommitted })), struck: [] },
      by: { actor, today },
    }
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // meeting or an item its reader cannot read is none.
  async read(meeting) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM meeting.meeting WHERE id = $1', [meeting])
    return rows[0] ?? null
  },

  async item(meeting, item) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM meeting.item WHERE meeting = $1 AND id = $2', [meeting, item])
    return rows[0] ?? null
  },

  // The number as the item's identity makes it, which its insert writes
  // under.
  async reserve() {
    const { rows } = await tx.query<{ id: string }>(`SELECT nextval(pg_get_serial_sequence('meeting.item', 'id'))::text AS id`)
    return Number(rows[0].id)
  },

  async append(next, from, presenters = {}) {
    if (from === null) {
      const { rowCount } = await tx.query(
        `INSERT INTO meeting.meeting (id, circle, title, at, place, link, scheduled) VALUES ($1, $2, $3, $4::timestamp, $5, $6, $7)`,
        [next.id, next.circle, next.title, next.at, next.place, next.link, next.scheduled],
      )
      return rowCount === 1
    }
    if (next.status !== from.status) {
      const { rowCount } = await tx.query(`UPDATE meeting.meeting SET status = $2, settled = $3 WHERE id = $1 AND status = $4`, [
        next.id,
        next.status,
        next.settled,
        from.status,
      ])
      if (rowCount !== 1) {
        return false
      }
    }
    if (next.minuted !== from.minuted) {
      const { rowCount } = await tx.query(`UPDATE meeting.meeting SET minuted = coalesce(minuted, $2::date) WHERE id = $1`, [next.id, next.minuted])
      if (rowCount !== 1) {
        return false
      }
    }
    const was = new Map(from.agenda.map((i) => [i.id, i]))
    const is = new Set(next.agenda.map((i) => i.id))
    for (const i of from.agenda.filter((i) => !is.has(i.id))) {
      const { rowCount } = await tx.query('DELETE FROM meeting.item WHERE meeting = $1 AND id = $2', [next.id, i.id])
      if (rowCount !== 1) {
        return false
      }
    }
    for (const i of next.agenda) {
      const before = was.get(i.id)
      if (!before) {
        const { rowCount } = await tx.query(
          `INSERT INTO meeting.item (id, meeting, pos, title, presenter, minutes) OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6)`,
          [i.id, next.id, i.pos, i.title, presenters[i.id] ?? '', i.minutes],
        )
        if (rowCount !== 1) {
          return false
        }
      } else if (before.pos !== i.pos) {
        const { rowCount } = await tx.query('UPDATE meeting.item SET pos = $3 WHERE meeting = $1 AND id = $2', [next.id, i.id, i.pos])
        if (rowCount !== 1) {
          return false
        }
      }
    }
    return true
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
