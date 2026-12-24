import type { Query } from '@cella/org-db'

// The views the bill feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  bills: {
    view: 'bill.bills',
    published: true,
    by: [],
    columns: ['id', 'supplier', 'reference', 'issued', 'due', 'category', 'net', 'vat', 'total', 'status', 'recorded', 'approved', 'paid', 'circle', 'currency'],
    order: [],
  },
  taxes: {
    view: 'bill.taxes',
    published: true,
    by: [],
    columns: ['bill', 'rate', 'base', 'tax', 'circle', 'currency', 'levy'],
    order: [],
  },
}
