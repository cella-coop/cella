import type { Query } from '@cella/org-db'

// The payslip feat's published queries, each a view reading as its
// reader, `server/drivers/pg/007-queries.sql`, which a graft joining the
// payslip feat reads it through, never its tables, and the web shell
// serves as any query (architecture/package.md, "Queries in SQL", "Permission
// propagation").
export const queries: Record<string, Query> = {
  slips: {
    view: 'payslip.slips',
    by: ['month'],
    columns: ['circle', 'month', 'member', 'minutes', 'currency', 'gross', 'employee', 'employer', 'net'],
    order: ['month', 'member'],
  },
  salaries: {
    view: 'payslip.salaries',
    by: ['member'],
    columns: ['circle', 'member', 'since', 'until', 'currency', 'gross'],
    order: ['member', 'since'],
  },
  schedule: {
    view: 'payslip.schedule',
    by: [],
    columns: ['circle', 'month', 'generated', 'approved', 'paid'],
    order: ['month'],
  },
  booked: {
    view: 'payslip.booked',
    by: ['month'],
    columns: ['month', 'member', 'gross', 'employee', 'employer', 'net', 'circle'],
    order: ['month'],
  },
  runs: {
    view: 'payslip.runs',
    by: [],
    columns: ['month', 'approved', 'paid', 'circle'],
    order: ['month'],
  },
}
