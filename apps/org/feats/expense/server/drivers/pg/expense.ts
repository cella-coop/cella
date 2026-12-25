import { literal, numbered, today, whole, type Db, type Read } from '@cella/org-db'
import { named, stack } from '@cella/org-vat'
import { categories, type Expense, type Offered } from '../../../shared/models/expense.ts'

const fields = (category: string) => `e.id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.label, ${category} AS category, e.currency,
  cella.minor(e.net) AS net, cella.minor(e.vat) AS vat, e.levies, expense.total(e) AS total, e.receipt, e.status,
  to_char(e.submitted, 'YYYY-MM-DD') AS submitted, to_char(e.decided, 'YYYY-MM-DD') AS decided, e.decider,
  to_char(e.reimbursed, 'YYYY-MM-DD') AS reimbursed`
const columns = fields('e.category')

// An expense's figures as SQL gives them, minor units as text, read whole,
// never through a float, each levy stacked on its VAT named as its
// jurisdiction, `at`, names it.
const figures = (r: Expense, at: string): Expense => ({
  ...r, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total),
  levies: r.levies && r.levies.map((l) => ({ ...l, name: named(l.levy, at) })),
})

// The jurisdiction whose levies its expenses bear, as the database's
// record names it.
const levying = async (db: Db): Promise<string> =>
  (await db.query<{ at: string }>('SELECT coalesce(subdivision, country) AS at FROM cella.jurisdiction')).rows[0].at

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
  const at = await levying(db)
  return rows.map((r) => figures(r, at))
}

// The expenses of the ids asked, in their order, one the reader cannot
// read or that is not there left out.
export async function expense(db: Db, ids: readonly string[]): Promise<Expense[]> {
  const { rows } = await db.query<Expense>(`SELECT ${columns} FROM expense.expense e WHERE e.id = ANY($1::text[])`, [ids])
  const at = await levying(db)
  const by = new Map(rows.map((r) => [r.id, figures(r, at)]))
  return ids.flatMap((id) => by.get(id) ?? [])
}

// What a new claim's form offers: the verdict date, its default day, the
// name of the coop's VAT, `GST` in Quebec, and each levy its jurisdiction,
// as the database's record names it, stacks on it, by its key and name,
// each typed by its tax in a field of its own.
export async function offered(db: Db): Promise<Offered> {
  const [vat, ...stacked] = stack(await levying(db))
  return { today: await today(db), vat: vat.name, levies: stacked.map(({ levy, name }) => ({ levy, name })) }
}
