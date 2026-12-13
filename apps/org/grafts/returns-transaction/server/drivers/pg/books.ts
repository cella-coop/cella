import type { Db } from '@cella/org-db'
import type { Books, Open, Row } from '../../ports/index.ts'

// The Books port over `returns_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async lines(distribution) {
    const { rows } = await tx.query<Row>('SELECT account, side, cents FROM returns_transaction.lines($1)', [distribution])
    return rows
  },

  async link(distribution, entry) {
    await tx.query('INSERT INTO returns_transaction.distribution (distribution, entry) VALUES ($1, $2)', [distribution, entry])
  },
})
