import { whole, type Db, type Read } from '@cella/org-db'
import type { Taxed } from '@cella/org-vat'
import type { Detail, Issuing, Lined, Listed, Printed, Rated, Received, Seller } from '../../../shared/models/invoice.ts'

// An invoice is overdue when something is owed past its due date, the
// scope's day (`cella.verdict_date()`): a read, so no guard depends on it.
const overdue = `(s.owed > 0 AND i.due < cella.verdict_date())`
const columns = (state: string) => `i.id, to_char(i.issued, 'YYYY-MM-DD') AS issued, to_char(i.due, 'YYYY-MM-DD') AS due, i.bill_to, i.label, i.currency,
  s.total::bigint AS total, s.paid::bigint AS paid, s.owed::bigint AS owed, s.credit::bigint AS credit, ${state} AS state,
  ${overdue} AS overdue,
  to_char(i.sent, 'YYYY-MM-DD') AS sent, to_char(i.voided, 'YYYY-MM-DD') AS voided`
const listed = columns('s.state')

// Postgres sends bigints as text; amounts are read back whole, their minor
// units held exactly, never through a float.
const cents = <T extends object>(row: T, keys: (keyof T)[]): T =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k, keys.includes(k as keyof T) ? whole(v, true) : v])) as T

const money: (keyof Listed)[] = ['total', 'paid', 'owed', 'credit']

// The invoices as the collection lists them, the latest first, each
// standing as its badge shows it: overdue where it is.
export const listing: Read = {
  sql: `SELECT ${columns(`CASE WHEN ${overdue} THEN 'overdue' ELSE s.state END`)}, i.series, i.number, i.circle
        FROM invoice.invoice i JOIN invoice.standing s ON s.id = i.id`,
  order: 'series DESC, number DESC',
}

// The latest first.
export async function invoices(db: Db): Promise<Listed[]> {
  const { rows } = await db.query<Listed>(`SELECT ${listed} FROM invoice.invoice i JOIN invoice.standing s ON s.id = i.id ORDER BY i.series DESC, i.number DESC`)
  return rows.map((r) => cents(r, money))
}

// The invoices by id, each with its lines and its payments, in the order
// asked; one the reader cannot read or that is not there is left out.
export async function invoice(db: Db, ids: readonly string[]): Promise<Detail[]> {
  const found = await db.query<Detail>(
    `SELECT ${listed}, i.series, i.number, i.bill_address, cella.minor(i.net) AS net, cella.minor(i.vat) AS vat, i.reason
     FROM invoice.invoice i JOIN invoice.standing s ON s.id = i.id WHERE i.id = ANY($1::text[])`,
    [ids],
  )
  const lines = await db.query<Lined & { invoice: string }>(
    `SELECT invoice, n::text AS id, n, description, quantity::text AS quantity, cella.minor(unit_price) AS unit_price,
            cella.minor(amount) AS amount, invoice.percent(vat_rate)::text AS vat_rate
     FROM invoice.line WHERE invoice = ANY($1::text[]) ORDER BY invoice, n`,
    [ids],
  )
  const payments = await db.query<Received & { invoice: string }>(
    `SELECT invoice, id::text AS id, receipt::int AS receipt, to_char(at, 'YYYY-MM-DD') AS at, cella.minor(amount) AS amount, method, reference
     FROM invoice.payment WHERE invoice = ANY($1::text[]) ORDER BY invoice, at, id`,
    [ids],
  )
  const rated = await db.query<Rated & { invoice: string }>(
    `SELECT invoice, service, jurisdiction, code, invoice.percent(rate)::text AS rate, to_char(day, 'YYYY-MM-DD') AS day
     FROM invoice.rated WHERE invoice = ANY($1::text[])`,
    [ids],
  )
  const rates = new Map(rated.rows.map(({ invoice: i, ...t }): [string, Rated] => [i, t]))
  const by = new Map(found.rows.map((r): [string, Detail] => [r.id, {
    ...cents(r, [...money, 'net', 'vat']),
    lines: lines.rows.filter((l) => l.invoice === r.id).map(({ invoice: _, ...l }) => cents(l, ['unit_price', 'amount'])),
    payments: payments.rows.filter((p) => p.invoice === r.id).map(({ invoice: _, ...p }) => cents(p, ['amount'])),
    rated: rates.get(r.id) ?? null,
  }]))
  return ids.flatMap((id) => by.get(id) ?? [])
}

export async function offered(db: Db): Promise<Issuing> {
  const series = await db.query<{ name: string; next: number }>('SELECT name, next FROM invoice.series ORDER BY name DESC')
  const billed = await db.query<{ bill_to: string }>('SELECT DISTINCT bill_to FROM invoice.invoice ORDER BY bill_to')
  const taxing = await db.query<{ destination: boolean }>(`SELECT cella.jurisdiction_data('invoice') ->> 'rates' IS NOT NULL AS destination`)
  return { series: series.rows, billed: billed.rows.map((r) => r.bill_to), destination: taxing.rows[0].destination }
}

// What the invoices' PDFs print, by id, in the order asked: each invoice,
// its VAT by rate from `invoice.taxed`, and the seller as the invoice
// issued it; one the reader cannot read or that is not there is left out.
export async function printed(db: Db, ids: readonly string[]): Promise<Printed[]> {
  const found = await invoice(db, ids)
  const taxed = await db.query<Taxed & { invoice: string }>(
    'SELECT invoice, rate::text AS rate, base::bigint AS base, tax::bigint AS tax FROM invoice.taxed WHERE invoice = ANY($1::text[]) ORDER BY invoice, rate',
    [ids],
  )
  const sellers = await db.query<{ id: string; seller: Seller }>('SELECT id, seller FROM invoice.invoice WHERE id = ANY($1::text[])', [ids])
  const seller = new Map(sellers.rows.map((r) => [r.id, r.seller]))
  return found.flatMap((i) => {
    const sold = seller.get(i.id)
    return sold ? [{ invoice: i, taxed: taxed.rows.filter((t) => t.invoice === i.id).map(({ invoice: _, ...t }) => cents(t, ['base', 'tax'])), seller: sold }] : []
  })
}
