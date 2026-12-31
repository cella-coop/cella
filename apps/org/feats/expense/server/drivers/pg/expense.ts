import { numbered, today, whole, type Db, type Read } from '@cella/org-db'
import { named, stack } from '@cella/org-vat'
import type { Expense, Offered } from '../../../shared/models/expense.ts'
import type { Category } from '../../../shared/models/jurisdiction.ts'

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

// The categories the build's jurisdiction charges an expense to, each in
// its data's order, `n` (shared/models/jurisdiction.ts).
const charged = `jsonb_array_elements(cella.jurisdiction_data('expense') -> 'categories') WITH ORDINALITY AS c(category, n)`

// A category's label as the jurisdiction's data names it, or null where
// the data does not label its code.
const labelled = `(SELECT c.category ->> 'label' FROM ${charged} WHERE c.category ->> 'code' = e.category)`

// The categories an expense may be charged to, in the order a form offers
// them.
export async function categories(db: Db): Promise<Category[]> {
  return (await db.query<Category>(`SELECT c.category ->> 'code' AS code, c.category ->> 'label' AS label FROM ${charged} ORDER BY c.n`)).rows
}

// The expenses as the collection lists them, the latest spent first, each
// category by its label as its badge shows it, or its code where the
// data does not label it.
export const listing: Read = {
  sql: `SELECT ${fields(`coalesce(${labelled}, e.category)`)}, e.circle FROM expense.expense e`,
  order: `day DESC, ${numbered('id', 'DESC')}`,
}

// Every expense, the latest spent first.
export async function expenses(db: Db): Promise<Expense[]> {
  const { rows } = await db.query<Expense>(`SELECT ${columns} FROM expense.expense e ORDER BY e.day DESC, ${numbered('e.id', 'DESC')}`)
  const at = await levying(db)
  return rows.map((r) => figures(r, at))
}

// The expenses of the ids asked, in their order, each with its
// category's label, one the reader cannot read or that is not there left
// out.
export async function expense(db: Db, ids: readonly string[]): Promise<Expense[]> {
  const { rows } = await db.query<Expense>(`SELECT ${columns}, ${labelled} AS named FROM expense.expense e WHERE e.id = ANY($1::text[])`, [ids])
  const at = await levying(db)
  const by = new Map(rows.map((r) => [r.id, figures(r, at)]))
  return ids.flatMap((id) => by.get(id) ?? [])
}

// What a new claim's form offers: the verdict date, its default day, the
// categories its jurisdiction charges an expense to, the name of the
// coop's VAT, `GST` in Quebec, and each levy its jurisdiction, as the
// database's record names it, stacks on it, by its key and name, each
// typed by its tax in a field of its own.
export async function offered(db: Db): Promise<Offered> {
  const [vat, ...stacked] = stack(await levying(db))
  return { today: await today(db), categories: await categories(db), vat: vat.name, levies: stacked.map(({ levy, name }) => ({ levy, name })) }
}
