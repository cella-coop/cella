import type { Columns, Guard } from '@cella/org-db'
import type { Logging } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in employment-timesheet's guard
// (`server/drivers/pg/004-whose.sql`): the payload as `p`, the worker as `w`.
const columns: Columns<Logging> = {
  day: { sql: 'p.day', type: 'date' },
  start: { sql: 'w.start', type: 'date' },
  until: { sql: 'w.until', type: 'date' },
}

// Every guard employment-timesheet registers: its one, from rules.
export const guards: Guard<Logging>[] = [{ fn: 'employment_timesheet.whose', on: ['timesheet:entry:log'], columns }]
