import type { Db, Read } from '@cella/org-db'
import type { Detail, Entry, MonthRow, Months, Sheet } from '../../../shared/models/timesheet.ts'

const hours = '(e.minutes / 60.0)::float8'

const columns = `e.id::text AS id, e.circle, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, s.month, ${hours} AS hours,
  e.billable, e.note, s.state`

const from = `FROM timesheet.entry e
  JOIN timesheet.sheet s ON s.member = e.member AND s.month = timesheet.month_of(e.day) AND s.circle = e.circle`

// Every entry as the collection lists it, the latest day first: its kind
// as its badge shows it, its note or, without one, its hours, and its
// worker's name, core's person's, which the collection groups by; its
// month and where it stands read from its period itself, as the sheet
// reads them, never through the sheet's sums over every entry, which
// leave the planner no estimate of how many entries the join keeps.
export const entries: Read = {
  sql: `SELECT e.id::text AS id, e.circle, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, p.month, ${hours} AS hours,
          CASE WHEN e.billable THEN 'billable' ELSE 'internal' END AS billable,
          coalesce(nullif(e.note, ''), ${hours}::text || ' h') AS note,
          CASE WHEN p.approved IS NOT NULL THEN 'approved' WHEN p.submitted IS NOT NULL THEN 'submitted' ELSE 'open' END AS state, w.name AS who, e.id AS n
        FROM timesheet.entry e
        JOIN timesheet.period p ON p.member = e.member AND p.month = timesheet.month_of(e.day) AND p.circle = e.circle
        LEFT JOIN person.person w ON w.address = e.member`,
  order: 'day DESC, member, n',
}

const sheetColumns = `circle, member, month, hours::float8 AS hours, billable::float8 AS billable, entries,
  to_char(submitted, 'YYYY-MM-DD') AS submitted, to_char(approved, 'YYYY-MM-DD') AS approved, approver, state`

// A person's months on core's people, the latest first and each
// circle's in turn, as `actor` sees them: each keyed by its month and
// circle, `YYYY-MM/<circle>`, with its approver's name, core's
// person's, which its `hoursFor` plug draws.
export async function months(db: Db, person: string, actor: string | null): Promise<Months> {
  const { rows } = await db.query<MonthRow>(
    `SELECT s.month || '/' || s.circle AS id, s.circle, s.member, s.month, s.hours::float8 AS hours, s.billable::float8 AS billable, s.entries,
            to_char(s.submitted, 'YYYY-MM-DD') AS submitted, to_char(s.approved, 'YYYY-MM-DD') AS approved, s.approver, s.state, a.name AS approver_name
     FROM timesheet.sheet s LEFT JOIN person.person a ON a.address = s.approver
     WHERE s.member = $1 ORDER BY s.month DESC, s.circle`,
    [person],
  )
  return { months: rows, own: actor === person, acting: actor !== null }
}

// A member's months, the latest first, each circle's in turn.
export async function sheets(db: Db, member: string): Promise<Sheet[]> {
  const { rows } = await db.query<Sheet>(`SELECT ${sheetColumns} FROM timesheet.sheet WHERE member = $1 ORDER BY month DESC, circle`, [member])
  return rows
}

// A member's month in a circle.
export async function sheet(db: Db, member: string, month: string, circle: string): Promise<Sheet | null> {
  const { rows } = await db.query<Sheet>(
    `SELECT ${sheetColumns} FROM timesheet.sheet WHERE member = $1 AND month = $2 AND circle = $3`,
    [member, month, circle],
  )
  return rows[0] ?? null
}

export async function entry(db: Db, id: string): Promise<Detail | null> {
  if (!/^\d{1,18}$/.test(id)) {
    return null
  }
  const { rows } = await db.query<Entry>(`SELECT ${columns} ${from} WHERE e.id = $1`, [id])
  const e = rows[0]
  if (!e) {
    return null
  }
  const s = await sheet(db, e.member, e.month, e.circle)
  return s ? { ...e, sheet: s } : null
}
