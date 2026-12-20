import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Correcting, Paying } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in transaction's guards
// (`server/drivers/pg/`): the entry as `e`, the payload as `p` or `x`,
// and a correction's latest before it as `latest`.

const paid: Columns<Paying> = {
  entry: { sql: 'p.entry' },
  id: { sql: 'e.id' },
  amount: { sql: 'p.amount' },
  supplier: { sql: "transaction.code('supplier')" },
  bank: { sql: "transaction.code('bank')" },
}

const corrected: Columns<Correcting> = {
  entry: { sql: 'x.entry' },
  id: { sql: 'e.id' },
  corrects: { sql: 'e.corrects' },
  named: { sql: 'x.corrects' },
  latest: { sql: 'latest.id' },
  base: { sql: 'x.base' },
}

// Every guard transaction registers: its two from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards = [
  { fn: 'transaction.pays', on: ['transaction:transaction:pay'], columns: paid } satisfies Guard<Paying>,
  { fn: 'transaction.corrects', on: ['transaction:transaction:adjust'], columns: corrected } satisfies Guard<Correcting>,
  ...bodyGuards('transaction'),
]
