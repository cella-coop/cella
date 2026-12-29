import type { Query } from '@cella/org-db'

// The views the invoice-project graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  charges: {
    view: 'invoice_project.charges',
    published: true,
    by: [],
    columns: ['invoice', 'project', 'circle', 'project_circle'],
    order: [],
  },
  totals: {
    view: 'invoice_project.totals',
    published: true,
    by: [],
    columns: ['project', 'net'],
    order: ['project'],
  },
  invoiced: {
    view: 'invoice_project.invoiced',
    published: true,
    by: [],
    columns: ['project', 'currency', 'net'],
    order: ['project', 'currency'],
  },
}
