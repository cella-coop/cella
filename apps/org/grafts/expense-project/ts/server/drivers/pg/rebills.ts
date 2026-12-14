import type { Db } from '@cella/org-db'
import type { Open, Rebills } from '../../ports/index.ts'

// The Rebills port over `expense_project.rebill`, on a write's transaction.
export const postgres: Open = (tx: Db): Rebills => ({
  async circle(expense) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM expense.expense WHERE id = $1', [expense])
    return rows[0]?.circle
  },

  async rebill(expense, project) {
    await tx.query(
      `INSERT INTO expense_project.rebill (expense, project) VALUES ($1, $2)
       ON CONFLICT (expense) DO UPDATE SET project = excluded.project`,
      [expense, project],
    )
  },
})
