import type { Db } from '@cella/org-db'
import type { Posted, Entered } from '../../../shared/models/posted.ts'

// Where each distribution of the ids it reads stands, in their order:
// the entry that posted it, and whether it is approved and distributed.
// It reads the distribution through returns' `returns.drafted` and its
// posting through core's `circle.linked`, so an entry its reader cannot
// read is Restricted, posted but its id null.
export async function posted(db: Db, ids: readonly string[]): Promise<Posted[]> {
  const { rows } = await db.query<{ id: string; posted: boolean; entry: string | null; approved: boolean; distributed: boolean }>(
    `SELECT d.id, p.entry IS NOT NULL AS posted, e.id AS entry, d.approved IS NOT NULL AS approved, d.distributed IS NOT NULL AS distributed
     FROM returns.drafted d
     LEFT JOIN circle.linked(NULL::returns_transaction.distribution) p ON p.distribution = d.id
     LEFT JOIN transaction.entries e ON e.id = p.entry
     WHERE d.id = ANY($1::text[])`,
    [ids],
  )
  const by = new Map(rows.map(({ id, posted, entry, ...r }) => [id, { ...r, entry: posted ? { id: entry } : null }]))
  return ids.map((id) => by.get(id) ?? { entry: null, approved: false, distributed: false })
}

// What each journal entry of the ids it reads posts of a distribution, in
// their order, from the entry's side. Its posting read through core's
// `circle.linked`, each of an entry its reader reads, so a distribution
// its reader cannot read is Restricted, its id null.
export async function posts(db: Db, entries: readonly string[]): Promise<Entered[][]> {
  const { rows } = await db.query<Entered & { of: string }>(
    `SELECT p.entry AS of, d.id AS distribution
     FROM circle.linked(NULL::returns_transaction.distribution) p
     JOIN transaction.entries e ON e.id = p.entry
     LEFT JOIN returns.drafted d ON d.id = p.distribution
     WHERE p.entry = ANY($1::text[]) ORDER BY d.id IS NULL, d.id`,
    [entries],
  )
  return entries.map((id) => rows.filter((r) => r.of === id).map(({ of: _, ...r }) => r))
}
