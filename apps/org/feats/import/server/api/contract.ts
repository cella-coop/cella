import type { Query } from '@cella/org-db'

// The views the import feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  runs: {
    view: 'import.runs',
    published: true,
    by: [],
    columns: ['id', 'kind', 'day', 'dry', 'settled', 'refused', 'circle'],
    order: [],
  },
}
