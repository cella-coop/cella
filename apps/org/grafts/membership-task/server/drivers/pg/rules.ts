import type { Columns, Guard } from '@cella/org-db'
import type { Assigning } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in membership-task's guard
// (`server/drivers/pg/002-powers.sql`): the task the payload names as `t`.
const assigned: Columns<Assigning> = {
  task: { sql: 't.id' },
}

// Every guard membership-task registers, from its rules.
export const guards = [{ fn: 'membership_task.assigns', on: ['membership-task:task:assign'], columns: assigned } satisfies Guard<Assigning>]
