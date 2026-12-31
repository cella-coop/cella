import type { Query } from '@cella/org-db'

// The invoice feat's published queries, each a view reading as its
// reader, `server/drivers/pg/012-queries.sql`, `013-billing.sql` and
// `invoice.standing` in `001-invoice.sql`, which a graft joining the
// invoice feat reads it through, never its tables, and the web shell
// serves as any query (architecture/package.md, "Queries in SQL", "Permission
// propagation").
export const queries: Record<string, Query> = {
  booked: {
    view: 'invoice.booked',
    by: [],
    columns: ['id', 'net', 'vat', 'total', 'issued', 'voided', 'circle'],
    order: ['id'],
  },
  received: {
    view: 'invoice.received',
    by: ['invoice'],
    columns: ['id', 'invoice', 'amount', 'circle'],
    order: ['id'],
  },
  numbering: {
    view: 'invoice.numbering',
    by: [],
    columns: ['name', 'next', 'until', 'circle'],
    order: ['name'],
  },
  levied: {
    view: 'invoice.levied',
    by: ['id'],
    columns: ['id', 'levy', 'cents', 'circle'],
    order: ['levy'],
  },
  billing: {
    view: 'invoice.billing',
    by: [],
    columns: ['id', 'circle', 'label', 'issued', 'currency', 'net', 'voided'],
    order: ['id'],
  },
  standing: {
    view: 'invoice.standing',
    by: [],
    columns: ['id', 'total', 'paid', 'owed', 'credit', 'state', 'currency'],
    order: ['id'],
  },
}
