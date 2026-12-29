import type { Query } from '@cella/org-db'

// The view core field publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, a query of its own: the analytics
// shell reads it, and the web shell serves it through the port, each
// value read only where its record is (architecture/sql.md, "Analytical
// contracts").
export const contract: Record<string, Query> = {
  values: {
    view: 'field.values',
    published: true,
    by: [],
    columns: ['field', 'name', 'type', 'ref', 'kind', 'record', 'feat', 'circle', 'text', 'number', 'amount', 'currency', 'day'],
    personal: [],
    order: [],
  },
}
