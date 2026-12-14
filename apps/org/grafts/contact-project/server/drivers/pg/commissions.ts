import type { Db } from '@cella/org-db'
import type { Commissions, Open } from '../../ports/index.ts'

// The Commissions port over `contact_project.commission`, on a write's
// transaction.
export const postgres: Open = (tx: Db): Commissions => ({
  async link(project, contact) {
    await tx.query(
      `INSERT INTO contact_project.commission (project, contact) VALUES ($1, $2)
       ON CONFLICT (project) DO UPDATE SET contact = excluded.contact`,
      [project, contact],
    )
  },

  async circle(project) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM project.project WHERE id = $1', [project])
    return rows[0]?.circle
  },
})
