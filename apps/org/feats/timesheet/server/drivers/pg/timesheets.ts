import type { Db } from '@cella/org-db'
import { key, type Evolved, type Month, type Timed } from '../../../shared/models/evolve.ts'
import type { By, Open, Timesheets } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// An entry's columns as evolve holds them, but the commitments to its
// minutes, which the log keeps.
const entry = `e.circle, e.id::text AS id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.minutes, e.billable, e.note`

// A month's columns as evolve holds them.
const month = `p.circle, p.member, p.month, to_char(p.submitted, 'YYYY-MM-DD') AS submitted,
  to_char(p.approved, 'YYYY-MM-DD') AS approved, p.approver`

type Loaded = Omit<Timed, 'committed'>

const held = (t: Loaded | null, m: Month | null): Evolved => ({
  entries: new Map(t ? [[t.id, { ...t, committed: [] }]] : []),
  months: new Map(m ? [[key(m), m]] : []),
})

// The Timesheets port over `timesheet.entry` and `timesheet.period`, on
// the reader's connection for a load and on a write's transaction for the
// rest.
export const postgres: Open = (tx: Db): Timesheets => ({
  // The id as the id column's identity makes it.
  async claim(input) {
    const { rows } = await tx.query<{ entry: string; circle: string; m: Month | null } & By>(
      `SELECT w.entry, w.circle, (SELECT row_to_json(r) FROM (SELECT ${month} FROM timesheet.period p
           WHERE p.member = $1 AND p.month = timesheet.month_of($2::date) AND p.circle = w.circle) r) AS m, ${by}
       FROM (SELECT nextval(pg_get_serial_sequence('timesheet.entry', 'id'))::text AS entry, coalesce($3, circle.assembly()) AS circle) w`,
      [input.member, input.day, input.circle ?? null],
    )
    const { entry: id, circle, m, actor, today } = rows[0]
    return { entry: id, circle, state: held(null, m), by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as, so an
  // entry its reader cannot read is none, and so is a month.
  async load(id) {
    const { rows } = await tx.query<{ e: Loaded | null; m: Month | null }>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT ${entry} FROM timesheet.entry e WHERE e.id::text = $1) r) AS e,
         (SELECT row_to_json(r) FROM (SELECT ${month} FROM timesheet.entry e JOIN timesheet.period p
           ON p.member = e.member AND p.month = timesheet.month_of(e.day) AND p.circle = e.circle WHERE e.id::text = $1) r) AS m`,
      [id],
    )
    const { e, m } = rows[0]
    return e ? held(e, m) : null
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  // Under the row-level policies of whoever the connection reads as, as
  // `load` reads.
  async month(period) {
    const { rows } = await tx.query<Month>(`SELECT ${month} FROM timesheet.period p WHERE p.member = $1 AND p.month = $2 AND p.circle = $3`, [
      period.member,
      period.month,
      period.circle,
    ])
    return held(null, rows[0] ?? null)
  },

  async entries(period) {
    const { rows } = await tx.query<{ entries: number }>(
      `SELECT count(*)::integer AS entries FROM timesheet.entry e
       WHERE e.member = $1 AND timesheet.month_of(e.day) = $2 AND e.circle = $3 AND e.minutes > 0`,
      [period.member, period.month, period.circle],
    )
    return rows[0].entries
  },

  // Each month's version read first, its row locked: for an update where
  // `next` moves it, so two writes of one month queue, and shared where it
  // does not, as the entry's triggers read it, so an approval waits for a
  // log or a correction under way.
  async append(next, from, minutes) {
    for (const [k, m] of next.months) {
      const was = from.months.get(k)
      const moves = !was || was.submitted !== m.submitted || was.approved !== m.approved
      const { rows } = await tx.query<{ approved: string | null }>(
        `SELECT to_char(approved, 'YYYY-MM-DD') AS approved FROM timesheet.period
         WHERE member = $1 AND month = $2 AND circle = $3 FOR ${moves ? 'UPDATE' : 'SHARE'}`,
        [m.member, m.month, m.circle],
      )
      if ((rows[0]?.approved ?? null) !== (was?.approved ?? null)) {
        return false
      }
    }
    for (const [k, m] of next.months) {
      const was = from.months.get(k)
      if (m.submitted !== null && m.submitted !== (was?.submitted ?? null)) {
        await tx.query(
          `INSERT INTO timesheet.period (member, month, circle, submitted) VALUES ($1, $2, $3, $4)
           ON CONFLICT (member, month, circle) DO UPDATE SET submitted = coalesce(timesheet.period.submitted, excluded.submitted)`,
          [m.member, m.month, m.circle, m.submitted],
        )
      }
      if (m.approved !== null && m.approved !== (was?.approved ?? null)) {
        await tx.query('UPDATE timesheet.period SET approved = $4, approver = $5 WHERE member = $1 AND month = $2 AND circle = $3', [
          m.member,
          m.month,
          m.circle,
          m.approved,
          m.approver,
        ])
      }
    }
    for (const [id, t] of next.entries) {
      const was = from.entries.get(id)
      if (!was) {
        await tx.query('INSERT INTO timesheet.entry (id, member, day, minutes, billable, note, circle) VALUES ($1, $2, $3, $4, $5, $6, $7)', [
          id,
          t.member,
          t.day,
          minutes,
          t.billable,
          t.note,
          t.circle,
        ])
      } else if (t.committed.length > was.committed.length) {
        await tx.query('UPDATE timesheet.entry SET minutes = least(minutes, $2) WHERE id = $1', [id, minutes])
      }
    }
    return true
  },

  async lock(entry) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM timesheet.entry WHERE id = $1 FOR UPDATE`,
      [entry],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(entry, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE timesheet.entry SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('timesheet.entry', 'id', id::text, body) AS snapshot`,
      [entry, snapshot],
    )
    return rows[0] ?? null
  },
})
