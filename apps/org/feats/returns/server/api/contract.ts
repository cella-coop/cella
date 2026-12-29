import type { Query } from '@cella/org-db'

// The views the returns feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  distributions: {
    view: 'returns.distributions',
    published: true,
    by: [],
    columns: ['id', 'year', 'surplus', 'basis', 'approved', 'distributed', 'circle', 'currency'],
    order: [],
  },
  shares: {
    view: 'returns.shares',
    published: true,
    by: [],
    columns: ['distribution', 'kind', 'percent', 'amount', 'circle', 'currency'],
    order: [],
  },
  terms_adopted: {
    view: 'returns.terms_adopted',
    published: true,
    by: [],
    columns: ['id', 'from', 'salary', 'hours', 'equal', 'capital', 'interest', 'adopted', 'circle'],
    order: [],
  },
  parts: {
    view: 'returns.parts',
    published: true,
    by: [],
    columns: ['distribution', 'basis', 'workers', 'quantity', 'paid_in', 'amount', 'currency'],
    order: ['distribution', 'basis'],
  },
}
