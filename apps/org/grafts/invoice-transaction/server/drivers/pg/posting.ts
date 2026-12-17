import { whole, type Db } from '@cella/org-db'
import type { Posted } from '../../../shared/models/posting.ts'

// Every line an invoice's issue, payments and void posted, entry by
// entry, for each invoice of the ids it reads, in their order.
export async function postings(db: Db, ids: readonly string[]): Promise<Posted[][]> {
  const { rows } = await db.query<Posted & { of: string }>(
    `SELECT p.invoice AS of, p.entry || '/' || l.n AS id, p.entry, p.event, to_char(e.date, 'YYYY-MM-DD') AS date, l.account, l.side,
            cella.minor(l.amount) AS cents
     FROM invoice_transaction.posting p
     JOIN transaction.entry e ON e.id = p.entry
     JOIN transaction.line l ON l.entry = p.entry
     WHERE p.invoice = ANY($1::text[]) ORDER BY p.entry, l.n`,
    [ids],
  )
  return ids.map((id) => rows.filter((r) => r.of === id).map(({ of: _, ...r }) => ({ ...r, cents: whole(r.cents) })))
}
