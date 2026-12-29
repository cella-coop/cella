import type { Query } from '@cella/org-db'

// The views the contact-project graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  commissions: {
    view: 'contact_project.commissions',
    published: true,
    by: [],
    columns: ['project', 'contact', 'circle', 'contact_circle'],
    order: [],
  },
}
