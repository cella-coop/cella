import { whole, type Db } from '@cella/org-db'
import type { Posted } from '../../../shared/models/posting.ts'

// Every line an expense's approval and reimbursement posted, entry by
// entry, for each expense of the ids it reads, in their order.
export async function postings(db: Db, ids: readonly string[]): Promise<Posted[][]> {
  const { rows } = await db.query<Posted & { of: string }>(
    `SELECT p.expense AS of, p.entry || '/' || l.n AS id, p.entry, p.event, to_char(e.date, 'YYYY-MM-DD') AS date, l.account, l.side,
            cella.minor(l.amount) AS cents
     FROM expense_transaction.posting p
     JOIN transaction.entry e ON e.id = p.entry
     JOIN transaction.line l ON l.entry = p.entry
     WHERE p.expense = ANY($1::text[]) ORDER BY p.entry, l.n`,
    [ids],
  )
  return ids.map((id) => rows.filter((r) => r.of === id).map(({ of: _, ...r }) => ({ ...r, cents: whole(r.cents) })))
}
