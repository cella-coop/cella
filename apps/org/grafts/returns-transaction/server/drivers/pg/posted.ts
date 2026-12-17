import type { Db } from '@cella/org-db'
import type { Posted } from '../../../shared/models/posted.ts'

// Where each distribution of the ids it reads stands, in their order:
// the entry that posted it, and whether it is approved and distributed.
export async function posted(db: Db, ids: readonly string[]): Promise<Posted[]> {
  const { rows } = await db.query<Posted & { id: string }>(
    `SELECT d.id, p.entry, d.approved IS NOT NULL AS approved, d.distributed IS NOT NULL AS distributed
     FROM returns.distribution d LEFT JOIN returns_transaction.distribution p ON p.distribution = d.id
     WHERE d.id = ANY($1::text[])`,
    [ids],
  )
  const by = new Map(rows.map(({ id, ...r }) => [id, r]))
  return ids.map((id) => by.get(id) ?? { entry: null, approved: false, distributed: false })
}
