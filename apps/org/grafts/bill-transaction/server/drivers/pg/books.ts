import type { Db } from '@cella/org-db'
import type { Books, Open, Row } from '../../ports/index.ts'

// The Books port over `bill_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async lines(bill, event) {
    const { rows } = await tx.query<Row>('SELECT account, side, cents FROM bill_transaction.lines($1, $2)', [bill, event])
    return rows
  },

  async link(entry, bill, event) {
    await tx.query('INSERT INTO bill_transaction.posting (entry, bill, event) VALUES ($1, $2, $3)', [entry, bill, event])
  },
})
