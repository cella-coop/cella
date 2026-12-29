import type { Query } from '@cella/org-db'

// The timesheet feat's published queries, each a view reading as its
// reader, `server/drivers/pg/009-queries.sql` and `001-timesheet.sql`'s
// sheet, which a graft joining the timesheet feat reads it through, never
// its tables, and the web shell serves as any query (architecture/package.md,
// "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  logged: {
    view: 'timesheet.logged',
    by: ['member'],
    columns: ['circle', 'id', 'member', 'day', 'minutes', 'billable'],
    order: ['day', 'id'],
  },
  periods: {
    view: 'timesheet.periods',
    by: ['member'],
    columns: ['circle', 'member', 'month', 'submitted', 'approved'],
    order: ['month', 'circle'],
  },
  sheet: {
    view: 'timesheet.sheet',
    by: ['member'],
    columns: ['circle', 'member', 'month', 'submitted', 'approved', 'approver', 'hours', 'billable', 'entries', 'state'],
    order: ['month', 'circle'],
  },
}
