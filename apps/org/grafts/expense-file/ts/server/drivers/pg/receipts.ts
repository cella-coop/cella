import type { Db } from '@cella/org-db'
import type { Open, Receipts } from '../../ports/index.ts'

// The Receipts port over `expense_file.receipt`, on a write's transaction.
export const postgres: Open = (tx: Db): Receipts => ({
  async circle(expense) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM expense.expense WHERE id = $1', [expense])
    return rows[0]?.circle
  },

  async attach(expense, file) {
    await tx.query('INSERT INTO expense_file.receipt (expense, file) VALUES ($1, $2)', [expense, file])
  },
})
