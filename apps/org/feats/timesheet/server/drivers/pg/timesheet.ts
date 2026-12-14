import type { Db, Read } from '@cella/org-db'
import type { Detail, Entry, MonthRow, Months, Period, Sheet } from '../../../shared/models/timesheet.ts'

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

// The sheets of the months it reads, each a member's month in a circle,
// the latest first, each circle's and member's in turn, one the reader
// cannot read or that is not there left out.
export async function sheet(db: Db, periods: readonly Period[]): Promise<Sheet[]> {
  const { rows } = await db.query<Sheet>(
    `SELECT ${sheetColumns} FROM timesheet.sheet
     JOIN unnest($1::text[], $2::text[], $3::text[]) AS k(member, month, circle) USING (member, month, circle)
     ORDER BY month DESC, circle, member`,
    [periods.map((p) => p.member), periods.map((p) => p.month), periods.map((p) => p.circle)],
  )
  return [...new Map(rows.map((s) => [`${s.member} ${s.month} ${s.circle}`, s])).values()]
}

// The entries of the ids it reads, each with its month's sheet, the
// latest day first, one the reader cannot read or that is not there left
// out.
export async function entry(db: Db, ids: readonly string[]): Promise<Detail[]> {
  const wanted = ids.filter((id) => /^\d{1,18}$/.test(id))
  const { rows } = await db.query<Entry>(`SELECT ${columns} ${from} WHERE e.id = ANY($1::bigint[]) ORDER BY e.day DESC, e.member, e.id`, [wanted])
  const sheets = await sheet(db, rows)
  return rows.flatMap((e) => {
    const s = sheets.find((s) => s.member === e.member && s.month === e.month && s.circle === e.circle)
    return s ? [{ ...e, sheet: s }] : []
  })
}

// An entry as its page reads it, with its month's sheet.
export const item = async (db: Db, id: string): Promise<Detail | null> => (await entry(db, [id]))[0] ?? null
