import { numbered, type Db } from '@cella/org-db'
import type { Receipt } from '../../../shared/models/receipt.ts'

// How many receipts each expense holds, by the expense's id.
export async function counts(db: Db): Promise<Record<string, { receipts: number }>> {
  const { rows } = await db.query<{ expense: string; n: number }>('SELECT expense, count(*)::int AS n FROM expense_file.receipt GROUP BY expense')
  return Object.fromEntries(rows.map((r) => [r.expense, { receipts: r.n }]))
}

// The same as the list reads it: every expense, none where it holds none.
export const receipted = `SELECT e.id, count(r.file)::int AS receipts
  FROM expense.expense e LEFT JOIN expense_file.receipt r ON r.expense = e.id GROUP BY e.id`

// The receipts attached to each expense of the ids it reads, in their
// order, the first attached first.
export async function receipts(db: Db, expenses: readonly string[]): Promise<Receipt[][]> {
  const { rows } = await db.query<Receipt & { expense: string }>(
    `SELECT r.expense, f.id, b.h ->> 'name' AS name, b.h ->> 'type' AS type, (b.h ->> 'size')::integer AS size, b.h ->> 'uploaded' AS uploaded
     FROM expense_file.receipt r JOIN file.file f ON f.id = r.file, LATERAL (SELECT blob.held(f.blob) AS h) b
     WHERE r.expense = ANY($1::text[]) ORDER BY ${numbered('f.id')}`,
    [expenses],
  )
  return expenses.map((e) => rows.filter((r) => r.expense === e).map(({ expense: _, ...r }) => r))
}
