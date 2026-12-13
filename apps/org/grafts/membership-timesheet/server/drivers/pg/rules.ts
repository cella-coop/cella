import type { Columns, Guard } from '@cella/org-db'
import type { Logging } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in membership-timesheet's guard
// (`server/drivers/pg/002-whose.sql`): the member the payload names as `m`.
const logged: Columns<Logging> = {
  status: { sql: 'm.status' },
}

// Every guard membership-timesheet registers, from its rules.
export const guards = [{ fn: 'membership_timesheet.whose', on: ['timesheet:entry:log'], columns: logged } satisfies Guard<Logging>]
