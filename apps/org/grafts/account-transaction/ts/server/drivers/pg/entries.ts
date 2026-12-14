import type { Db } from '@cella/org-db'
import type { Entries, Open } from '../../ports/index.ts'

// The Entries port over `transaction.entry`, on a write's transaction.
export const postgres: Open = (tx: Db): Entries => ({
  async circle(entry) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM transaction.entry WHERE id = $1', [entry])
    return rows[0]?.circle
  },
})
