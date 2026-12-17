import type { Query } from '@cella/org-db'

// The invoice feat's published query, a view reading as its reader,
// `server/drivers/pg/013-billing.sql`, which a graft joining the invoice
// feat reads it through, never its table, and the web shell serves as
// any query (architecture.md, "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  billing: {
    view: 'invoice.billing',
    by: [],
    columns: ['id', 'circle', 'label', 'issued', 'currency', 'net', 'voided'],
    order: ['id'],
  },
}
