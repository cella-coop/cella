import type { Db } from '@cella/org-db'
import type { Charges, Open } from '../../ports/index.ts'

// The Charges port over `invoice_project.charge`, on a write's transaction.
export const postgres: Open = (tx: Db): Charges => ({
  async link(invoice, project) {
    await tx.query(
      `INSERT INTO invoice_project.charge (invoice, project) VALUES ($1, $2)
       ON CONFLICT (invoice) DO UPDATE SET project = excluded.project`,
      [invoice, project],
    )
  },

  async circle(invoice) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM invoice.invoice WHERE id = $1', [invoice])
    return rows[0]?.circle
  },
})
