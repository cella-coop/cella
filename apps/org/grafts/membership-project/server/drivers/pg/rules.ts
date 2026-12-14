import type { Columns, Guard } from '@cella/org-db'
import type { Crewing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in membership-project's guards
// (`server/drivers/pg/004-crew.sql`): the project the payload names as `p`.
const crewed: Columns<Crewing> = {
  project: { sql: 'p.id' },
  archived: { sql: 'p.archived' },
}

// Every guard membership-project registers: its crew's from rules, and
// the budget's, SQL's alone.
export const guards = [
  { fn: 'membership_project.crews', on: ['membership-project:project:crew'], columns: crewed } satisfies Guard<Crewing>,
  { fn: 'membership_project.covers', sqlOnly: 'several records: the shares granted from the project\'s budget, their currencies and their sum, by membership_project.pot' } satisfies Guard,
]
