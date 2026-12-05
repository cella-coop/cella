import { literal, numbered, today, whole, type Db, type Read } from '@cella/org-db'
import type { Taxed } from '@cella/org-vat'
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

// A bill with its lines and its VAT by rate.
export async function bill(db: Db, id: string): Promise<Detail | null> {
  const found = await db.query<Listed>(`SELECT ${columns} FROM bill.bill b WHERE b.id = $1`, [id])
  if (!found.rows[0]) {
    return null
  }
  const lines = await db.query<Lined>(
    `SELECT n::text AS id, n, description, quantity::text AS quantity, cella.minor(unit_price) AS unit_price,
            cella.minor(amount) AS amount, vat_rate::text AS vat_rate
     FROM bill.line WHERE bill = $1 ORDER BY n`,
    [id],
  )
  const taxed = await db.query<Taxed>(
    'SELECT rate::text AS rate, base, tax FROM bill.taxed t WHERE t.bill = $1 ORDER BY t.rate',
    [id],
  )
  return {
    ...figures(found.rows[0]),
    lines: lines.rows.map((l) => ({ ...l, unit_price: whole(l.unit_price), amount: whole(l.amount) })),
    taxed: taxed.rows.map((t) => ({ ...t, base: whole(t.base), tax: whole(t.tax) })),
  }
}

export async function offered(db: Db): Promise<Recording> {
  const { rows } = await db.query<{ supplier: string }>('SELECT DISTINCT supplier FROM bill.bill ORDER BY supplier')
  return { suppliers: rows.map((r) => r.supplier), today: await today(db) }
}
