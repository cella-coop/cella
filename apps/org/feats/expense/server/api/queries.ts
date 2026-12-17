import type { Query } from '@cella/org-db'

// The expense feat's published query, a view reading as its reader,
// `server/drivers/pg/008-claims.sql`, which a graft joining the expense
// feat reads it through, never its table, and the web shell serves as
// any query (architecture.md, "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  claims: {
    view: 'expense.claims',
    by: [],
    columns: ['id', 'circle', 'member', 'day', 'label', 'currency', 'total', 'status'],
    order: ['id'],
  },
}
