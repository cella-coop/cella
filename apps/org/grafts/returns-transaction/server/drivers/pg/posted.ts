import type { Db } from '@cella/org-db'
import type { Posted } from '../../../shared/models/posted.ts'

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
