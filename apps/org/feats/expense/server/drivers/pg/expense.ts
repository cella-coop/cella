import { literal, numbered, whole, type Db, type Read } from '@cella/org-db'
import { categories, type Expense } from '../../../shared/models/expense.ts'

const fields = (category: string) => `e.id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.label, ${category} AS category, e.currency,
  cella.minor(e.net) AS net, cella.minor(e.vat) AS vat, expense.total(e) AS total, e.receipt, e.status,
  to_char(e.submitted, 'YYYY-MM-DD') AS submitted, to_char(e.decided, 'YYYY-MM-DD') AS decided, e.decider,
  to_char(e.reimbursed, 'YYYY-MM-DD') AS reimbursed`
const columns = fields('e.category')

// An expense's figures as SQL gives them, minor units as text, read whole,
// never through a float.
const figures = (r: Expense): Expense => ({ ...r, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total) })

// A category as its badge shows it: its label, or its code where it has
// none.
const label = `CASE e.category ${categories.map((c) => `WHEN ${literal(c.code)} THEN ${literal(c.label)}`).join(' ')} ELSE e.category END`

// The expenses as the collection lists them, the latest spent first, each
// category by its label.
export const listing: Read = {
  sql: `SELECT ${fields(label)}, e.circle FROM expense.expense e`,
  order: `day DESC, ${numbered('id', 'DESC')}`,
}

// Every expense, the latest spent first.
export async function expenses(db: Db): Promise<Expense[]> {
  const { rows } = await db.query<Expense>(`SELECT ${columns} FROM expense.expense e ORDER BY e.day DESC, ${numbered('e.id', 'DESC')}`)
  return rows.map(figures)
}

// The expenses of the ids asked, in their order, one the reader cannot
// read or that is not there left out.
export async function expense(db: Db, ids: readonly string[]): Promise<Expense[]> {
  const { rows } = await db.query<Expense>(`SELECT ${columns} FROM expense.expense e WHERE e.id = ANY($1::text[])`, [ids])
  const by = new Map(rows.map((r) => [r.id, figures(r)]))
  return ids.flatMap((id) => by.get(id) ?? [])
}
