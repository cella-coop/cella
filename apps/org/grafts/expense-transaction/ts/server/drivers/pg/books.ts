import type { Db } from '@cella/org-db'
import type { Books, Open, Row } from '../../ports/index.ts'

// The Books port over `expense_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async lines(expense, event) {
    const { rows } = await tx.query<Row>('SELECT account, side, cents FROM expense_transaction.lines($1, $2)', [expense, event])
    return rows
  },

  async currency(expense) {
    const { rows: [{ currency }] } = await tx.query<{ currency: string }>('SELECT currency FROM expense.expense WHERE id = $1', [expense])
    return currency
  },

  async link(entry, expense, event) {
    await tx.query('INSERT INTO expense_transaction.posting (entry, expense, event) VALUES ($1, $2, $3)', [entry, expense, event])
  },
})
