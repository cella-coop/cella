import type { Db } from '@cella/org-db'

// The voting methods a choice may take, as the New motion form offers
// them, in their order.
export async function methods(db: Db): Promise<{ value: string; label: string }[]> {
  const { rows } = await db.query<{ value: string; label: string }>('SELECT id AS value, label FROM motion_proposal.method ORDER BY n')
  return rows
}
