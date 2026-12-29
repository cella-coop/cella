import type { Query } from '@cella/org-db'

// The views the transaction feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  months: {
    view: 'transaction.months',
    published: true,
    by: [],
    columns: ['month', 'entries', 'lines', 'debit', 'credit'],
    order: ['month'],
  },
  postings: {
    view: 'transaction.postings',
    published: true,
    by: [],
    columns: ['entry', 'day', 'account', 'debit', 'credit'],
    order: ['entry', 'account'],
  },
}
