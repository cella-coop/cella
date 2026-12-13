import type { Columns, Guard } from '@cella/org-db'
import type { Posted } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in expense-transaction's guards
// (`server/drivers/pg/001-expense-transaction.sql`): the expense as `e`, the event's
// posting as `p`, its entry as `t`; the day of the event is the
// expense's decision for a charge, its reimbursement for a payment.
const posted = (day: string): Columns<Posted> => ({
  expense: { sql: 'e.id' },
  entry: { sql: 'p.entry' },
  dated: { sql: 't.date' },
  day: { sql: day },
})

// Every guard expense-transaction registers, each from rules.
export const guards: Guard<Posted>[] = [
  { fn: 'expense_transaction.charged', on: ['expense:expense:approve'], columns: posted('e.decided') },
  { fn: 'expense_transaction.paid', on: ['expense:expense:reimburse'], columns: posted('e.reimbursed') },
]
