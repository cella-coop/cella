import { literal, numbered, today, whole, type Db, type Read } from '@cella/org-db'
import { named, stack, type Taxed } from '@cella/org-vat'
import { categories, type Detail, type Lined, type Listed, type Recording } from '../../../shared/models/bill.ts'

// A bill is overdue when it is not paid past its due date, the scope's
// day (`cella.verdict_date()`): a read, so no guard depends on it.
const standing = `CASE WHEN b.status <> 'paid' AND b.due < cella.verdict_date() THEN 'overdue' ELSE b.status END`
const fields = (category: string) => `b.id, b.supplier, b.reference, to_char(b.issued, 'YYYY-MM-DD') AS issued,
  to_char(b.due, 'YYYY-MM-DD') AS due, b.label, ${category} AS category, b.currency,
  cella.minor(b.net) AS net, cella.minor(b.vat) AS vat, cella.minor(b.total) AS total,
  b.status, ${standing} AS standing, to_char(b.recorded, 'YYYY-MM-DD') AS recorded, b.recorder,
  to_char(b.approved, 'YYYY-MM-DD') AS approved, b.approver, to_char(b.paid, 'YYYY-MM-DD') AS paid`
const columns = fields('b.category')

// A bill's figures as SQL gives them, its minor units as text, read whole,
// never through a float.
const figures = (r: Listed): Listed => ({ ...r, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total) })

// The jurisdiction whose levies its bills bear, as the database's record
// holds it, the VAT core library's `stack` and `named` read by.
const levying = async (db: Db): Promise<string> =>
  (await db.query<{ at: string }>('SELECT coalesce(subdivision, country) AS at FROM cella.jurisdiction')).rows[0].at

// A category as its badge shows it: its label, or its code where it has
// none.
const label = `CASE b.category ${categories.map((c) => `WHEN ${literal(c.code)} THEN ${literal(c.label)}`).join(' ')} ELSE b.category END`

// The bills as the collection lists them, the latest recorded first, each
// category by its label.
export const listing: Read = {
  sql: `SELECT ${fields(label)}, b.circle FROM bill.bill b`,
  order: `recorded DESC, ${numbered('id', 'DESC')}`,
}

// Every bill, the latest recorded first.
export async function bills(db: Db): Promise<Listed[]> {
  const { rows } = await db.query<Listed>(`SELECT ${columns} FROM bill.bill b ORDER BY b.recorded DESC, ${numbered('b.id', 'DESC')}`)
  return rows.map(figures)
}

// The bills by id, each with its lines and its tax by levy and rate, the
// VAT first, in the order asked; one the reader cannot read or that is not there is left out.
export async function bill(db: Db, ids: readonly string[]): Promise<Detail[]> {
  const found = await db.query<Listed>(`SELECT ${columns} FROM bill.bill b WHERE b.id = ANY($1::text[])`, [ids])
  const lines = await db.query<Lined & { bill: string }>(
    `SELECT l.bill, l.n::text AS id, l.n, l.description, l.quantity::text AS quantity, cella.minor(l.unit_price) AS unit_price,
            cella.minor(l.amount) AS amount, bill.percent(l.vat_rate)::text AS vat_rate,
            coalesce((SELECT jsonb_agg(jsonb_build_object('levy', s.levy, 'rate', bill.percent(s.rate)::text) ORDER BY s.levy)
                      FROM bill.stacked s WHERE s.bill = l.bill AND s.n = l.n), '[]') AS stacked
     FROM bill.line l WHERE l.bill = ANY($1::text[]) ORDER BY l.bill, l.n`,
    [ids],
  )
  const taxed = await db.query<Taxed & { bill: string }>(
    `SELECT t.bill, t.levy, t.rate::text AS rate, t.base, t.tax FROM bill.taxed t WHERE t.bill = ANY($1::text[])
     ORDER BY t.bill, t.levy <> 'vat', t.levy, t.rate`,
    [ids],
  )
  const at = await levying(db)
  const by = new Map(found.rows.map((r): [string, Detail] => [r.id, {
    ...figures(r),
    lines: lines.rows.filter((l) => l.bill === r.id).map(({ bill: _, ...l }) => ({ ...l, unit_price: whole(l.unit_price), amount: whole(l.amount) })),
    taxed: taxed.rows.filter((t) => t.bill === r.id).map(({ bill: _, ...t }) => ({ ...t, name: named(t.levy, at), base: whole(t.base), tax: whole(t.tax) })),
  }]))
  return ids.flatMap((id) => by.get(id) ?? [])
}

export async function offered(db: Db): Promise<Recording> {
  const { rows } = await db.query<{ supplier: string }>('SELECT DISTINCT supplier FROM bill.bill ORDER BY supplier')
  const levies = stack(await levying(db)).map(({ levy, name, standard }) => ({ levy, name, standard }))
  return { suppliers: rows.map((r) => r.supplier), today: await today(db), levies }
}
