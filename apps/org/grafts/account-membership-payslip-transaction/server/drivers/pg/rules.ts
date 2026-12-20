import type { Columns, Guard } from '@cella/org-db'
import type { Planning } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in its spread guard
// (`server/drivers/pg/001-account-membership-payslip-transaction.sql`): the payload as
// `x`, what the member was called and owes as `c`, the terms in force as
// `t`, the plan as `p`, the instalments withheld before as `k`, and the
// notary's actor and verdict date. A plan's columns are never null once
// it is there, which the rule's first clause holds, and compare with `=`;
// so do the instalments asked, which the rule reads with `=` only where
// they are there. Its day compares with `IS DISTINCT FROM`, as written.
const spread: Columns<Planning> = {
  member: { sql: 'x.member' },
  instalments: { sql: 'x.instalments', notNull: true, type: 'number' },
  called: { sql: 'c.member' },
  unpaid: { sql: 'c.unpaid', type: 'number' },
  limit: { sql: 't.instalments' },
  allowed: { sql: 't.instalments - k.n', type: 'number' },
  plan: { sql: 'p.member' },
  since: { sql: 'p.since' },
  planned: { sql: 'p.instalments', notNull: true },
  each: { sql: 'cella.minor(p.each)', notNull: true },
  share: { sql: '(c.unpaid + x.instalments - 1) / x.instalments', notNull: true },
  prior: { sql: 'p.prior', notNull: true },
  withheld: { sql: 'k.n', notNull: true },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
  allows: { sql: `coalesce('"' || circle_policy.says(t.policy) || '"', t.id || ' allow at most ' || t.instalments)` },
}

// Every guard account-membership-payslip-transaction registers: the
// spread's from rules, and the pay run's deduction, SQL's alone.
export const guards = [
  {
    fn: 'account_membership_payslip_transaction.deducted',
    sqlOnly: 'several records: the instalments the month\'s pay withheld against what its associates owe, and the lines its payment posted for them',
  } satisfies Guard,
  { fn: 'account_membership_payslip_transaction.spreads', on: ['account:capital:spread'], columns: spread } satisfies Guard<Planning>,
]
