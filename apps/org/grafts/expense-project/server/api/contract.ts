import type { Query } from '@cella/org-db'

// The views the expense-project graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  rebills: {
    view: 'expense_project.rebills',
    published: true,
    by: [],
    columns: ['expense', 'project', 'circle', 'project_circle'],
    order: [],
  },
  totals: {
    view: 'expense_project.totals',
    published: true,
    by: [],
    columns: ['project', 'expenses', 'approved', 'pending'],
    order: ['project'],
  },
  spent: {
    view: 'expense_project.spent',
    published: true,
    by: [],
    columns: ['project', 'currency', 'expenses', 'approved', 'pending'],
    order: ['project', 'currency'],
  },
}
