import type { Query } from '@cella/org-db'

// The views the report feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  thresholds: {
    view: 'report.thresholds',
    published: true,
    by: [],
    columns: ['since', 'burn', 'margin', 'circle'],
    order: [],
  },
}
