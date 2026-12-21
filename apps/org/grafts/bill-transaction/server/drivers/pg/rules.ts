import type { Columns, Guard } from '@cella/org-db'
import type { Posted } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in bill-transaction's guards
// (`server/drivers/pg/001-bill-transaction.sql`): the payload as `x`, the entry it names its `entry`, the bill as `b`, the event's posting
// as `p`, its entry as `t`; the day of the event is the bill's approval
// for a charge, its payment for a payment.
const posted = (day: string): Columns<Posted> => ({
  named: { sql: 'x.bill' },
  bill: { sql: 'b.id' },
  claimed: { sql: 'x.entry' },
  entry: { sql: 'p.entry' },
  dated: { sql: 't.date' },
  day: { sql: day },
})

// Every guard bill-transaction registers, each from rules.
export const guards: Guard<Posted>[] = [
  { fn: 'bill_transaction.charged', on: ['bill:bill:approve'], columns: posted('b.approved') },
  { fn: 'bill_transaction.paid', on: ['bill:bill:pay'], columns: posted('b.paid') },
]
