import type { Query } from '@cella/org-db'

// The views the payslip feat publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  months: {
    view: 'payslip.months',
    published: true,
    by: [],
    columns: ['month', 'payslips', 'minutes', 'gross', 'employee', 'employer', 'net', 'generated', 'approved', 'paid', 'currency'],
    order: ['month'],
  },
}
