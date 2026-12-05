import { whole, type Db, type Read } from '@cella/org-db'
import type { Line, Sheet, Statement } from '../../../shared/models/statement.ts'
import { basis } from './terms.ts'

const columns = `s.id, s.distribution, s.year, s.worker,
  (SELECT d.currency FROM returns.distribution d WHERE d.id = s.distribution) AS currency, s.amount, s.salary, s.hours, s.equal`

// A statement's figures as SQL gives them, minor units as text, read
// whole, never through a float, or none where erasure redacted its part.
const figures = <S extends Statement>(s: S): S => ({ ...s, amount: whole(s.amount, true), salary: whole(s.salary, true), hours: whole(s.hours, true), equal: whole(s.equal, true) })

// The statements as the collection lists them, the latest year first,
// the largest part first, each named by its worker.
export const parts: Read = {
  sql: `SELECT ${columns}, coalesce((SELECT n.name FROM person.person n WHERE n.address = s.worker), s.worker) AS name, s.circle FROM returns.statement s`,
  order: 'year DESC, amount DESC, worker',
}

// Each worker's part of each year's work share, the latest year first,
// the largest part first.
export async function statements(db: Db): Promise<Statement[]> {
  const { rows } = await db.query<Statement>(`SELECT ${columns} FROM returns.statement s ORDER BY s.year DESC, s.amount DESC, s.worker`)
  return rows.map(figures)
}

// A worker's statement for a year: their part by basis, against the
// portion each basis divides and its weight in the year's terms.
export async function statement(db: Db, id: string): Promise<Sheet | null> {
  const { rows } = await db.query<Statement & { approved: string | null; distributed: string | null; terms: string | null }>(
    `SELECT ${columns}, to_char(d.approved, 'YYYY-MM-DD') AS approved, to_char(d.distributed, 'YYYY-MM-DD') AS distributed,
       returns.terms_for(s.year) AS terms
     FROM returns.statement s JOIN returns.distribution d ON d.id = s.distribution WHERE s.id = $1`,
    [id],
  )
  if (!rows[0]) {
    return null
  }
  const s = figures(rows[0])
  const lines = await db.query<Line>(
    `SELECT p.basis AS id, p.basis, p.quantity, p.paid_in::text AS paid_in, cella.minor(p.amount) AS amount,
       returns.portion(p.distribution, p.basis) AS portion,
       CASE p.basis WHEN 'salary' THEN t.salary WHEN 'hours' THEN t.hours ELSE t.equal END::float8 AS weight
     FROM returns.part p LEFT JOIN returns.terms t ON t.id = $3
     WHERE p.distribution = $1 AND p.worker = $2
     ORDER BY array_position(ARRAY['salary', 'hours', 'equal'], p.basis)`,
    [s.distribution, s.worker, s.terms],
  )
  const { terms: ref, ...rest } = s
  return {
    ...rest,
    terms: ref ? await basis(db, ref) : null,
    lines: lines.rows.map((l) => ({ ...l, quantity: whole(l.quantity, true), amount: whole(l.amount, true), portion: whole(l.portion) })),
  }
}
