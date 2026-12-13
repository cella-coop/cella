import type { Columns, Guard } from '@cella/org-db'
import type { Drawer, Leaver, Payer, Repayee, Subscriber } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in account-membership-transaction's
// guards (`server/drivers/pg/002-capital.sql`, `server/drivers/pg/004-salted.sql`): the payload as
// `x`, the member as `m`, and the notary's actor, command and verdict
// date. A column never null once its record is there, which a rule before
// it holds, compares with `=`.

const drawer: Columns<Drawer> = {
  member: { sql: 'x.member' },
  actor: { sql: 'cella.actor()' },
  status: { sql: 'm.status' },
  account: { sql: 'w.account' },
  frozen: { sql: 'w.frozen', notNull: true },
  allowance: { sql: 'w.allowance', type: 'number' },
  drawn: { sql: 'w.drawn', type: 'number' },
  amount: { sql: 'd.amount' },
}

const payer: Columns<Payer> = {
  subscription: { sql: 'c.member' },
  amount: { sql: 'd.amount' },
  unpaid: { sql: 'c.unpaid', type: 'number' },
}

const repayee: Columns<Repayee> = {
  repayment: { sql: 'r.member' },
  paidBy: { sql: 'r.entry' },
  entry: { sql: 'x.entry' },
  due: { sql: 'r.due', type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const subscriber: Columns<Subscriber> = {
  member: { sql: 'm.address' },
  status: { sql: 'm.status', notNull: true },
  shares: { sql: 'm.shares', notNull: true },
  flaw: { sql: 'account.subscribe_flaw(m.shares, cella.verdict_date())' },
  subscription: { sql: 's.member' },
  subscribed: { sql: 's.entry' },
  entry: { sql: 'x.entry' },
  held: { sql: 's.account' },
  account: { sql: 'x.account' },
  bought: { sql: 's.shares', notNull: true },
  cost: { sql: 'cella.minor(s.amount)' },
  due: { sql: 'm.shares * cella.minor(t.share)' },
}

const leaver: Columns<Leaver> = {
  member: { sql: 'm.address' },
  status: { sql: 'm.status', notNull: true },
  exit: { sql: 'm.exit' },
  action: { sql: 'cella.action()', notNull: true },
  terms: { sql: 't.id' },
  withdrawal: { sql: 'w.member' },
  withdrawn: { sql: 'w.entry' },
  entry: { sql: 'x.entry' },
  unpaid: { sql: 'c.unpaid' },
}

// Every guard account-membership-transaction registers, each from rules.
export const guards = [
  { fn: 'account_membership_transaction.draws', on: ['account:account:draw'], columns: drawer } satisfies Guard<Drawer>,
  { fn: 'account_membership_transaction.pays', on: ['account:capital:pay'], columns: payer } satisfies Guard<Payer>,
  { fn: 'account_membership_transaction.repays', on: ['account:capital:repay'], columns: repayee } satisfies Guard<Repayee>,
  { fn: 'account_membership_transaction.subscribes', on: ['account:capital:subscribe'], columns: subscriber } satisfies Guard<Subscriber>,
  { fn: 'account_membership_transaction.withdraws', on: ['account:capital:withdraw', 'account:own:withdraw'], columns: leaver } satisfies Guard<Leaver>,
]
