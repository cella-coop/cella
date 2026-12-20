import type { Columns, Guard } from '@cella/org-db'
import type { Employing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in its employ guard
// (`server/drivers/pg/001-account-membership-returns-transaction.sql`): the payload as
// `x`, the member's split as `s`, their credit as `c` and the account it
// names as `a`. Each may be null where its record is not, so each
// compares with `IS DISTINCT FROM`. The code a refusal names is the
// jurisdiction's chart's.
const employed: Columns<Employing> = {
  member: { sql: 'x.member' },
  entry: { sql: 'x.entry' },
  split: { sql: 's.worker' },
  shares: { sql: 's.shares' },
  capital: { sql: 's.capital::numeric' },
  until: { sql: 's.until' },
  credit: { sql: 'c.member' },
  credited: { sql: 'c.entry' },
  bought: { sql: 'c.shares' },
  amount: { sql: 'cella.minor(c.amount)::numeric' },
  blocked: { sql: 'c.until' },
  account: { sql: 'a.code' },
  holder: { sql: 'a.holder' },
  parent: { sql: 'a.parent' },
  under: { sql: "account.code('paid-capital')" },
  frozen: { sql: 'a.frozen' },
  distribution: { sql: 'x.distribution' },
  credits: { sql: 'c.account' },
  workShare: { sql: "transaction.code('work-share')" },
}

// Every guard account-membership-returns-transaction registers: the
// employ's from rules, and the interest on capital, SQL's alone.
export const guards = [
  { fn: 'account_membership_returns_transaction.employs', on: ['returns:part:employ'], columns: employed } satisfies Guard<Employing>,
  {
    fn: 'account_membership_returns_transaction.interest',
    sqlOnly: 'several records: the distribution\'s interest, against the rate its terms give on the capital the journal holds',
  } satisfies Guard,
]
