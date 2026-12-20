import type { Columns, Guard } from '@cella/org-db'
import type { Placing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in membership-project's guards
// (`server/drivers/pg/004-place.sql`): the payload as `w`, the project it
// names as `p`, and the first person it names who is no active member as
// `i`.
const placing: Columns<Placing> = {
  named: { sql: 'w.project' },
  project: { sql: 'p.id' },
  archived: { sql: 'p.archived' },
  inactive: { sql: 'i.member' },
}

// Every guard membership-project registers: its placing's from rules, and
// the budget's, SQL's alone.
export const guards = [
  { fn: 'membership_project.places', on: ['membership-project:project:place'], columns: placing } satisfies Guard<Placing>,
  { fn: 'membership_project.covers', sqlOnly: 'several records: the shares granted from the project\'s budget, their currencies and their sum, by membership_project.pot' } satisfies Guard,
]
