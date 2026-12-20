import type { Columns, Guard } from '@cella/org-db'
import type { Attaching } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in expense-file's guard
// (`server/drivers/pg/001-expense-file.sql`): the payload as `x`, the expense as `e`,
// the file attached to it as `r`, the file feat's check of the file, and
// the notary's command and actor.
const columns: Columns<Attaching> = {
  action: { sql: 'cella.action()' },
  file: { sql: 'x.file' },
  named: { sql: 'x.expense' },
  id: { sql: 'e.id' },
  member: { sql: 'e.member' },
  status: { sql: 'e.status' },
  attached: { sql: 'r.file' },
  stored: { sql: "file.stored(x.file, 'expense-receipt', e.member)" },
  actor: { sql: 'cella.actor()' },
}

// Every guard expense-file registers: its one, from rules, on an
// attachment and on a capture.
export const guards: Guard<Attaching>[] = [{ fn: 'expense_file.attaches', on: ['expense-file:expense:attach', 'expense:expense:capture'], columns }]
