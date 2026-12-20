import type { Columns, Guard } from '@cella/org-db'
import type { Rebilling } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in expense-project's guard
// (`server/drivers/pg/001-expense-project.sql`): the payload as `x`, the expense as `e`,
// the project as `p`, and the notary's actor.
const columns: Columns<Rebilling> = {
  named: { sql: 'x.expense' },
  id: { sql: 'e.id' },
  member: { sql: 'e.member' },
  status: { sql: 'e.status' },
  under: { sql: 'x.project' },
  project: { sql: 'p.id' },
  archived: { sql: 'p.archived' },
  actor: { sql: 'cella.actor()' },
}

// Every guard expense-project registers: its one, from rules.
export const guards: Guard<Rebilling>[] = [{ fn: 'expense_project.files', on: ['expense-project:expense:rebill'], columns }]
