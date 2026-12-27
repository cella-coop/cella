import type { Query } from '@cella/org-db'

// The employment feat's published queries, each a view reading as its reader,
// `server/drivers/pg/008-queries.sql`, which a graft joining the
// employment feat reads it through, never its table, and the web shell
// serves as any query (architecture/package.md, "Queries in SQL", "Permission
// propagation").
export const queries: Record<string, Query> = {
  staff: {
    view: 'employment.staff',
    by: [],
    columns: ['circle', 'address', 'job', 'contract', 'start', 'until', 'minutes', 'hired'],
    order: ['address'],
  },
  contracts: {
    view: 'employment.contracts',
    by: [],
    columns: ['address', 'start', 'until', 'circle'],
    order: ['address'],
  },
}
