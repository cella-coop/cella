import { numbered, whole, type Db, type Read } from '@cella/org-db'
import type { Booked, Detail, Journaled } from '../../../shared/models/transaction.ts'

const listed = `e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.label, e.currency, e.corrects, e.receipt::int AS receipt,
  transaction.amount(e.id) AS amount`

// The journal as the collection lists it, the latest entry first.
export const listing: Read = {
  sql: `SELECT ${listed}, e.circle FROM transaction.entry e`,
  order: numbered('id', 'DESC'),
}

// The journal, the latest entry first.
export async function journal(db: Db): Promise<Journaled[]> {
  const { rows } = await db.query<Journaled>(`SELECT ${listed} FROM transaction.entry e ORDER BY ${numbered('e.id', 'DESC')}`)
  return rows.map((r) => ({ ...r, amount: whole(r.amount) }))
}

// The entries of the ids asked, in their order, each with its lines and
// the entries that correct it, one the reader cannot read or that is not
// there left out: three queries, whatever the number of ids.
export async function entry(db: Db, ids: readonly string[]): Promise<Detail[]> {
  const found = await db.query<Journaled>(`SELECT ${listed} FROM transaction.entry e WHERE e.id = ANY($1::text[])`, [ids])
  const lines = await db.query<Booked & { entry: string }>(
    `SELECT entry, n::text AS id, n, account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = ANY($1::text[]) ORDER BY entry, n`,
    [ids],
  )
  const corrected = await db.query<{ id: string; corrects: string }>(
    `SELECT id, corrects FROM transaction.entry WHERE corrects = ANY($1::text[]) ORDER BY ${numbered('id')}`,
    [ids],
  )
  const by = new Map(found.rows.map((r) => [r.id, r]))
  return ids.flatMap((id) => {
    const e = by.get(id)
    return e
      ? [{
          ...e,
          amount: whole(e.amount),
          lines: lines.rows.filter((l) => l.entry === id).map(({ entry: _, ...l }) => ({ ...l, cents: whole(l.cents) })),
          corrected: corrected.rows.filter((r) => r.corrects === id).map((r) => r.id),
        }]
      : []
  })
}
