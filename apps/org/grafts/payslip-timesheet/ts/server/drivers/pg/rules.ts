import type { Guard } from '@cella/org-db'

// Every guard payslip-timesheet registers: its one, SQL's alone.
export const guards: Guard[] = [
  {
    fn: 'payslip_timesheet.timed',
    sqlOnly: 'several records: every payslip of the month against its member\'s months in each circle, their approval and their minutes',
  },
]
