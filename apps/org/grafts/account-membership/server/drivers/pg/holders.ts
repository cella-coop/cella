import type { Db } from '@cella/org-db'
import type { Holders, Open } from '../../ports/index.ts'

// The Holders port over `account_membership.*`.
export const postgres: Open = (tx: Db): Holders => ({
  async unfrozen(member) {
    const { rows } = await tx.query<{ unfrozen: boolean }>('SELECT account_membership.unfrozen($1) AS unfrozen', [member])
    return Boolean(rows[0]?.unfrozen)
  },
})
