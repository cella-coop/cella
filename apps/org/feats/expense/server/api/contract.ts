import type { Query } from '@cella/org-db'

// The views the expense feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  expenses: {
    view: 'expense.expenses',
    published: true,
    by: [],
    columns: ['id', 'member', 'day', 'category', 'net', 'vat', 'status', 'submitted', 'decided', 'reimbursed', 'circle', 'currency'],
    order: [],
  },
}
