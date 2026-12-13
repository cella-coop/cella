import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Correcting, Paying } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in transaction's guards
// (`server/drivers/pg/`): the entry as `e`, and the payload as `p` or `x`.

const paid: Columns<Paying> = {
  id: { sql: 'e.id' },
  amount: { sql: 'p.amount' },
}

const corrected: Columns<Correcting> = {
  id: { sql: 'e.id' },
  corrects: { sql: 'e.corrects' },
  named: { sql: 'x.corrects' },
}

// Every guard transaction registers: its two from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards = [
  { fn: 'transaction.pays', on: ['transaction:transaction:pay'], columns: paid } satisfies Guard<Paying>,
  { fn: 'transaction.corrects', on: ['transaction:transaction:adjust'], columns: corrected } satisfies Guard<Correcting>,
  ...bodyGuards('transaction'),
]
