import type { Guard } from '@cella/org-db'

// Every guard returns-timesheet registers, SQL's alone: its one `WHEN`
// reads several records, the distribution's parts by hours against its
// division by the minutes approved that year.
export const guards: Guard[] = [
  {
    fn: 'returns_timesheet.divides',
    sqlOnly: 'several records: the distribution\'s parts by hours against its portion divided by the minutes approved that year, by returns_timesheet.division',
  },
]
