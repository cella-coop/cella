import type { Db } from '@cella/org-db'
import type { Claimed } from '../../../shared/models/claim.ts'

// Each expense's member and decider, by name, by the expense's id.
export const claims = 'SELECT expense AS id, name, decider_name FROM expense_membership.claim'

// Each expense's member and decider, for each of the expenses it reads,
// in their order.
export async function claim(db: Db, expenses: readonly string[]): Promise<(Claimed | null)[]> {
  const { rows } = await db.query<Claimed & { expense: string }>(
    'SELECT expense, name, decider_name FROM expense_membership.claim WHERE expense = ANY($1::text[])',
    [expenses],
  )
  const by = new Map(rows.map(({ expense, ...r }) => [expense, r]))
  return expenses.map((e) => by.get(e) ?? null)
}
