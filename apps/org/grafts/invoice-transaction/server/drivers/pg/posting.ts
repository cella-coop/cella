import { whole, type Db } from '@cella/org-db'
import type { Posted } from '../../../shared/models/posting.ts'

// Every line an invoice's issue, payments and void posted, entry by
// entry, for each invoice of the ids it reads, in their order. Its
// postings read through core's `circle.linked`, each of an invoice its
// reader reads, so an entry they cannot read is one Restricted row
// after those they read, its event alone, every other field null.
export async function postings(db: Db, ids: readonly string[]): Promise<Posted[][]> {
  const { rows } = await db.query<Omit<Posted, 'cents'> & { of: string; cents: string | null }>(
    `SELECT p.invoice AS of, e.id || '/' || l.n AS id, e.id AS entry, p.event, to_char(e.date, 'YYYY-MM-DD') AS date, l.account, l.side,
            cella.minor(l.amount) AS cents
     FROM circle.linked(NULL::invoice_transaction.posting) p
     JOIN invoice.booked i ON i.id = p.invoice
     LEFT JOIN transaction.entries e ON e.id = p.entry
     LEFT JOIN transaction.lines l ON l.entry = e.id
     WHERE p.invoice = ANY($1::text[]) ORDER BY e.id IS NULL, e.id, l.n, p.event`,
    [ids],
  )
  return ids.map((id) => rows.filter((r) => r.of === id).map(({ of: _, ...r }) => ({ ...r, cents: whole(r.cents, true) })))
}
