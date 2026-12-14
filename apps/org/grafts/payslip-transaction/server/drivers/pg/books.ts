import type { Db } from '@cella/org-db'
import type { Added, Books, Kept, Open, Row } from '../../ports/index.ts'

// The Books port over `payslip_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async lines(month, event) {
    const { rows } = await tx.query<Row>(
      `SELECT l.account, l.side, l.cents, to_char(payslip.after($1) - 1, 'YYYY-MM-DD') AS day
       FROM payslip_transaction.lines($1, $2) l`,
      [month, event],
    )
    return rows
  },

  async added(month) {
    const { rows } = await tx.query<Added>('SELECT account, side, cents, person, owner FROM payslip_transaction.added($1)', [month])
    return rows
  },

  async link(entry, month, event) {
    await tx.query('INSERT INTO payslip_transaction.posting (entry, month, event) VALUES ($1, $2, $3)', [entry, month, event])
  },

  async keep(month, entry) {
    const { rows } = await tx.query<Kept>('SELECT field, subject, cents FROM payslip_transaction.keep($1, $2)', [month, entry])
    return rows
  },
})
