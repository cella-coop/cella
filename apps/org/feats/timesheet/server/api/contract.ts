import type { Query } from '@cella/org-db'

// The views the timesheet feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  months: {
    view: 'timesheet.months',
    published: true,
    by: [],
    columns: ['month', 'entries', 'members', 'minutes', 'billable'],
    order: ['month'],
  },
  entries: {
    view: 'timesheet.entries',
    published: true,
    by: [],
    columns: ['id', 'day', 'billable', 'minutes'],
    order: ['id'],
  },
}
