import type { Guard } from '@cella/org-db'

// Every guard payslip-returns registers: its one, SQL's alone.
export const guards: Guard[] = [
  {
    fn: 'payslip_returns.divides',
    sqlOnly: 'several records: the currencies of the year\'s salaries, and the distribution\'s parts against its work share divided among those with a salary that year',
  },
]
