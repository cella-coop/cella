import type { Db } from '@cella/org-db'
import type { Books, Open, Row } from '../../ports/index.ts'

// The Books port over `invoice_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async lines(invoice, event) {
    const { rows } = await tx.query<Row>('SELECT account, side, cents FROM invoice_transaction.lines($1, $2)', [invoice, event])
    return rows
  },

  async payment(payment) {
    const { rows } = await tx.query<Row>('SELECT account, side, cents FROM invoice_transaction.payment_lines($1)', [payment])
    return rows
  },

  async currency(invoice) {
    const { rows: [{ currency }] } = await tx.query<{ currency: string }>('SELECT currency FROM invoice.invoice WHERE id = $1', [invoice])
    return currency
  },

  async link(entry, invoice, event, payment) {
    await tx.query(
      'INSERT INTO invoice_transaction.posting (entry, invoice, event, payment) VALUES ($1, $2, $3, $4)',
      [entry, invoice, event, payment],
    )
  },
})
