import { numbered, type Db } from '@cella/org-db'
import type { Receipt } from '../../../shared/models/receipt.ts'

// How many receipts each expense its reader reads holds, by the expense's
// id, counting what `receipts` lists: a receipt they cannot read is one
// of them.
export async function counts(db: Db): Promise<Record<string, { receipts: number }>> {
  const { rows } = await db.query<{ expense: string; n: number }>(
    `SELECT r.expense, count(*)::int AS n
     FROM circle.linked(NULL::expense_file.receipt) r JOIN expense.claims e ON e.id = r.expense GROUP BY r.expense`,
  )
  return Object.fromEntries(rows.map((r) => [r.expense, { receipts: r.n }]))
}

// The same as the list reads it: every expense, none where it holds none,
// a receipt its reader cannot read counted as `receipts` lists it.
export const receipted = `SELECT e.id, count(r.file)::int AS receipts
  FROM expense.claims e LEFT JOIN circle.linked(NULL::expense_file.receipt) r ON r.expense = e.id GROUP BY e.id`

// The receipts attached to each expense of the ids it reads, in their
// order, the first attached first. Its receipts read through core's
// `circle.linked`, each of an expense its reader reads, so a file they
// cannot read is a Restricted row after those they read, every field
// null. A file's name, type and size are its blob's, by core's
// `blob.held`; `file.kept` publishes no blob, so the blob is read from
// file's table, under the same row-level policy, only of a file
// `file.kept` shows.
export async function receipts(db: Db, expenses: readonly string[]): Promise<Receipt[][]> {
  const { rows } = await db.query<Receipt & { expense: string }>(
    `SELECT r.expense, k.id, b.h ->> 'name' AS name, b.h ->> 'type' AS type, (b.h ->> 'size')::integer AS size, b.h ->> 'uploaded' AS uploaded
     FROM circle.linked(NULL::expense_file.receipt) r JOIN expense.claims e ON e.id = r.expense
     LEFT JOIN file.kept k ON k.id = r.file
     LEFT JOIN LATERAL (SELECT blob.held(f.blob) AS h FROM file.file f WHERE f.id = k.id) b ON true
     WHERE r.expense = ANY($1::text[]) ORDER BY k.id IS NULL, ${numbered('k.id')}`,
    [expenses],
  )
  return expenses.map((e) => rows.filter((r) => r.expense === e).map(({ expense: _, ...r }) => r))
}
