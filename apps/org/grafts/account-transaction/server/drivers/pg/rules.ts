import type { Columns, Guard } from '@cella/org-db'
import type { Carrying } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in account-transaction's carry
// guard (`server/drivers/pg/004-carry.sql`): the payload as `x`, the entry it names as
// `e`.
const carried: Columns<Carrying> = {
  entry: { sql: 'e.id' },
  dated: { sql: 'e.date' },
  date: { sql: 'x.date' },
}

// Every guard account-transaction registers: the carry's from rules, and
// the two over cash, SQL's alone.
export const guards = [
  { fn: 'account_transaction.cashless', sqlOnly: 'several records: the entry\'s lines, against the cash accounts of the chart' } satisfies Guard,
  { fn: 'account_transaction.restores', sqlOnly: 'several records: the entry\'s credits to each cash account, against what the entry it corrects debited it' } satisfies Guard,
  { fn: 'account_transaction.carries', on: ['account-transaction:entry:carry'], columns: carried } satisfies Guard<Carrying>,
]
