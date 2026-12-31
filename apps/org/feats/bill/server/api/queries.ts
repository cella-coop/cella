import type { Query } from '@cella/org-db'

// The bill feat's published queries, each a view reading as its reader,
// `server/drivers/pg/007-queries.sql`, which a graft joining the bill
// feat reads it through, never its tables, and the web shell serves as
// any query (architecture/package.md, "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  booked: {
    view: 'bill.booked',
    by: [],
    columns: ['id', 'category', 'net', 'vat', 'total', 'approved', 'paid', 'circle'],
    order: ['id'],
  },
  levied: {
    view: 'bill.levied',
    by: ['id'],
    columns: ['id', 'levy', 'cents', 'circle'],
    order: ['levy'],
  },
}
