import type { Query } from '@cella/org-db'

// The journal's published queries, each a view reading as its reader,
// `server/drivers/pg/012-queries.sql`, which a graft joining the
// transaction feat reads it through, never its tables, and the web shell
// serves as any query (architecture/package.md, "Queries in SQL", "Permission
// propagation").
export const queries: Record<string, Query> = {
  entries: {
    view: 'transaction.entries',
    by: [],
    columns: ['id', 'date', 'label', 'circle'],
    order: ['id'],
  },
  lines: {
    view: 'transaction.lines',
    by: ['entry'],
    columns: ['entry', 'n', 'account', 'side', 'amount', 'circle'],
    order: ['n'],
  },
  taxes: {
    view: 'transaction.taxes',
    by: [],
    columns: ['month', 'levy', 'collected', 'deductible', 'owed'],
    order: ['month', 'levy'],
  },
}
