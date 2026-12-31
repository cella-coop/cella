import type { Query } from '@cella/org-db'

// The expense feat's published queries, each a view reading as its
// reader, `server/drivers/pg/007-queries.sql` and `008-claims.sql`, which
// a graft joining the expense feat reads it through, never its table, and
// the web shell serves as any query (architecture/package.md, "Queries in SQL",
// "Permission propagation").
export const queries: Record<string, Query> = {
  booked: {
    view: 'expense.booked',
    by: [],
    columns: ['id', 'category', 'net', 'vat', 'total', 'decided', 'reimbursed', 'circle'],
    order: ['id'],
  },
  levied: {
    view: 'expense.levied',
    by: ['id'],
    columns: ['id', 'levy', 'cents', 'circle'],
    order: ['levy'],
  },
  claims: {
    view: 'expense.claims',
    by: [],
    columns: ['id', 'circle', 'member', 'day', 'label', 'currency', 'total', 'status', 'decider', 'decided', 'submitted'],
    personal: ['member', 'decider'],
    order: ['id'],
  },
}
