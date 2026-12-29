import type { Query } from '@cella/org-db'

// The file feat's published query, a view reading as its reader,
// `server/drivers/pg/007-queries.sql`, which a graft joining the file
// feat reads it through, never its table, and the web shell serves as
// any query (architecture/package.md, "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  kept: {
    view: 'file.kept',
    by: [],
    columns: ['id', 'class', 'circle', 'blob'],
    order: ['id'],
  },
}
