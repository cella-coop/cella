import { whole, type Db } from '@cella/org-db'
import type { Posted, Entered } from '../../../shared/models/posting.ts'

// Every line a bill's approval and payment posted, entry by entry, for
// each bill of the ids it reads, in their order. Its postings read
// through core's `circle.linked`, each of a bill its reader reads, so an
// entry they cannot read is one Restricted row after those they read,
// its event alone, every other field null.
export async function postings(db: Db, ids: readonly string[]): Promise<Posted[][]> {
  const { rows } = await db.query<Omit<Posted, 'cents'> & { of: string; cents: string | null }>(
    `SELECT p.bill AS of, e.id || '/' || l.n AS id, e.id AS entry, p.event, to_char(e.date, 'YYYY-MM-DD') AS date, l.account, l.side,
            cella.minor(l.amount) AS cents
     FROM circle.linked(NULL::bill_transaction.posting) p
     JOIN bill.booked b ON b.id = p.bill
     LEFT JOIN transaction.entries e ON e.id = p.entry
     LEFT JOIN transaction.lines l ON l.entry = e.id
     WHERE p.bill = ANY($1::text[]) ORDER BY e.id IS NULL, e.id, l.n, p.event`,
    [ids],
  )
  return ids.map((id) => rows.filter((r) => r.of === id).map(({ of: _, ...r }) => ({ ...r, cents: whole(r.cents, true) })))
}

// What each journal entry of the ids it reads posts of a bill, in their
// order, from the entry's side. Its postings read through core's
// `circle.linked`, each of an entry its reader reads, so one its reader
// cannot read is Restricted, its event alone, its id null.
export async function posts(db: Db, entries: readonly string[]): Promise<Entered[][]> {
  const { rows } = await db.query<Entered & { of: string }>(
    `SELECT p.entry AS of, b.id AS bill, p.event
     FROM circle.linked(NULL::bill_transaction.posting) p
     JOIN transaction.entries e ON e.id = p.entry
     LEFT JOIN bill.booked b ON b.id = p.bill
     WHERE p.entry = ANY($1::text[]) ORDER BY b.id IS NULL, b.id, p.event`,
    [entries],
  )
  return entries.map((id) => rows.filter((r) => r.of === id).map(({ of: _, ...r }) => r))
}
