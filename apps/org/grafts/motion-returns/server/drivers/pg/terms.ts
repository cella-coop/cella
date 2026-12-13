import type { Db } from '@cella/org-db'
import type { Open, Terms } from '../../ports/index.ts'

// The Terms port over core's policies and the returns feat's marks.
export const postgres: Open = (tx: Db): Terms => ({
  // `returns.reads` of what the rule marks (`returns.marked_by`).
  async reads(policy) {
    const { rows } = await tx.query<{ reads: boolean }>(
      `SELECT returns.reads(returns.marked_by(p.id)) AS reads FROM policy.policy p WHERE p.id = $1 AND p.kind = 'rule'`,
      [policy],
    )
    return rows[0]?.reads ?? false
  },
})
