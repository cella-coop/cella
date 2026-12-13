import type { Guard } from '@cella/org-db'

// Every guard employment-payslip registers (`server/drivers/pg/003-whose.sql`): its
// one, SQL's alone.
export const guards: Guard[] = [
  {
    fn: 'employment_payslip.whose',
    sqlOnly: 'several records: every payslip of the run against its worker\'s employment, and every worker\'s last salary against their last day, no SELECT CASE',
  },
]
