import type { Query } from '@cella/org-db'

// The views the bill-transaction graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  postings: {
    view: 'bill_transaction.postings',
    published: true,
    by: [],
    columns: ['entry', 'bill', 'event', 'circle'],
    order: [],
  },
}
