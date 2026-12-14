import type { Db } from '@cella/org-db'
import type { Billings, Open } from '../../ports/index.ts'

// The Billings port over `contact_invoice.billing`, on a write's
// transaction.
export const postgres: Open = (tx: Db): Billings => ({
  async link(invoice, contact) {
    await tx.query(
      `INSERT INTO contact_invoice.billing (invoice, contact) VALUES ($1, $2)
       ON CONFLICT (invoice) DO UPDATE SET contact = excluded.contact`,
      [invoice, contact],
    )
  },

  async circle(invoice) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM invoice.invoice WHERE id = $1', [invoice])
    return rows[0]?.circle
  },
})
