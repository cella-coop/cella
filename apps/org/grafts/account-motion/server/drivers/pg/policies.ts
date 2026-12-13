import type { Db } from '@cella/org-db'
import type { Open, Policies } from '../../ports/index.ts'

// The Policies port over `policy.*`, read by `account.*`'s marks.
export const postgres: Open = (tx: Db): Policies => ({
  async reads(policy) {
    const { rows } = await tx.query<{ reads: boolean }>(
      `SELECT account.reads(account.marked_by(p.id)) AS reads FROM policy.policy p WHERE p.id = $1 AND p.kind = 'rule'`,
      [policy],
    )
    return Boolean(rows[0]?.reads)
  },
})
