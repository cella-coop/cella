import type { Columns, Guard } from '@cella/org-db'
import type { Drawer, Leaver, Payer, Repayee, Subscriber } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in account-membership-transaction's
// guards (`server/drivers/pg/002-capital.sql`, `server/drivers/pg/004-salted.sql`): the payload as
// `x`, the member as `m`, and the notary's actor, command and verdict
// date. A column never null once its record is there, which a rule before
// it holds, compares with `=`. The codes a refusal names are the
// jurisdiction's chart's, by `transaction.code` and `account.code`.

const drawer: Columns<Drawer> = {
  member: { sql: 'x.member' },
  actor: { sql: 'cella.actor()' },
  status: { sql: 'm.status' },
  account: { sql: 'w.account' },
  frozen: { sql: 'w.frozen', notNull: true },
  allowance: { sql: 'w.allowance', type: 'number' },
  drawn: { sql: 'w.drawn', type: 'number' },
  amount: { sql: 'd.amount' },
  entry: { sql: 'x.entry' },
  currentAccount: { sql: "transaction.code('member-current')" },
  bankAccount: { sql: "transaction.code('bank')" },
}

const payer: Columns<Payer> = {
  subscription: { sql: 'c.member' },
  amount: { sql: 'd.amount' },
  unpaid: { sql: 'c.unpaid', type: 'number' },
  owed: { sql: 'c.unpaid + d.amount', type: 'number' },
  entry: { sql: 'x.entry' },
  bankAccount: { sql: "transaction.code('bank')" },
  calledAccount: { sql: "transaction.code('capital-called')" },
  unpaidAccount: { sql: "transaction.code('capital-unpaid')" },
  capitalAccount: { sql: 'c.account' },
}

const repayee: Columns<Repayee> = {
  repayment: { sql: 'r.member' },
  paidBy: { sql: 'r.entry' },
  entry: { sql: 'x.entry' },
  due: { sql: 'r.due', type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
  nth: { sql: 'x.n', type: 'number' },
  paid: { sql: 'r.paid', type: 'date' },
  amount: { sql: 'cella.minor(r.amount)', type: 'number' },
  first: { sql: 'f.first', type: 'number' },
  repayableAccount: { sql: "transaction.code('capital-repayable')" },
  bankAccount: { sql: "transaction.code('bank')" },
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
  share: { sql: 'cella.minor(t.share)', type: 'number' },
  paidCapital: { sql: "account.code('paid-capital')" },
  calledAccount: { sql: "transaction.code('capital-called')" },
  unpaidAccount: { sql: "transaction.code('capital-unpaid')" },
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
  exited: { sql: 'm.exited', type: 'date' },
  repayments: { sql: 't.repayments', type: 'number' },
  owed: { sql: 'e.owed', type: 'number' },
  circles: { sql: 'h.circles' },
  circle: { sql: 'h.circle' },
  named: { sql: 'x.circle' },
  repayableAccount: { sql: "transaction.code('capital-repayable')" },
  unpaidAccount: { sql: "transaction.code('capital-unpaid')" },
  calledAccount: { sql: "transaction.code('capital-called')" },
}

// Every guard account-membership-transaction registers, each from rules.
export const guards = [
  { fn: 'account_membership_transaction.draws', on: ['account:account:draw'], columns: drawer } satisfies Guard<Drawer>,
  { fn: 'account_membership_transaction.pays', on: ['account:capital:pay'], columns: payer } satisfies Guard<Payer>,
  { fn: 'account_membership_transaction.repays', on: ['account:capital:repay'], columns: repayee } satisfies Guard<Repayee>,
  { fn: 'account_membership_transaction.subscribes', on: ['account:capital:subscribe'], columns: subscriber } satisfies Guard<Subscriber>,
  { fn: 'account_membership_transaction.withdraws', on: ['account:capital:withdraw', 'account:own:withdraw'], columns: leaver } satisfies Guard<Leaver>,
]
