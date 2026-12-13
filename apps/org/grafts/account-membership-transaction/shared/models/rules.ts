import { rule, type Day } from '@cella/org-models'

// Account-membership-transaction's rules, declared once as data
// (architecture.md, "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the
// authority, run by the notary; its pg driver lists them and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. A guard judges a
// write as it leaves the member's capital, so a rule reads that, the
// payload and who wrote it when. That an entry's lines are exactly what
// the write posts, that a member's capital accounts hold nothing and are
// of one circle, the circle the payload names, and the repayments drawn
// up or paid before, read several records: those rules are SQL's alone.

// What `draws` judges: the member the payload names, their capital as the
// write leaves it, and the draw it recorded, every field null where there
// is none.
export interface Drawer {
  member: string | null
  actor: string | null
  status: string | null
  // Their capital account, and whether it is frozen.
  account: string | null
  frozen: boolean | null
  // Their draw limit and what they drew, this draw too, in cents.
  allowance: number | null
  drawn: number | null
  // The draw the write recorded, in cents.
  amount: number | null
}

// What `pays` judges: the subscription of the member the payload names,
// as the write leaves it, and the payment in from the bank it recorded.
export interface Payer {
  // Its member, where there is one.
  subscription: string | null
  // The payment in, in cents.
  amount: number | null
  // What is left to pay on it, this payment counted, in cents.
  unpaid: number | null
}

// What `repays` judges: the repayment the payload names, as the write
// leaves it.
export interface Repayee {
  // Its member, where there is one.
  repayment: string | null
  // The entry that paid it, and the entry the payload names.
  paidBy: string | null
  entry: string | null
  due: Day | null
  today: Day
}

// What `subscribes` judges: the member the payload names, and the
// subscription the write made.
export interface Subscriber {
  member: string | null
  status: string | null
  shares: number | null
  // What `account.subscribe_flaw` finds unsound in their shares on the
  // day, or null.
  flaw: string | null
  // The subscription, by its member, its entry and account, and those the
  // payload names.
  subscription: string | null
  subscribed: string | null
  entry: string | null
  held: string | null
  account: string | null
  // Its shares, what it cost, and what the shares come to at the share's
  // value on the day, in cents.
  bought: number | null
  cost: number | null
  due: number | null
}

// What `withdraws` judges: the member the payload names, who left, and the
// withdrawal the write made.
export interface Leaver {
  member: string | null
  status: string | null
  // How they left: `withdrew` by their right, or excluded.
  exit: string | null
  // The command judged.
  action: string
  // The terms governing the day they exited.
  terms: string | null
  // The withdrawal, by its member and entry, and the entry the payload
  // names.
  withdrawal: string | null
  withdrawn: string | null
  entry: string | null
  // What is left to pay on their subscription, in cents.
  unpaid: number | null
}

const draw = 'account:account:draw'
const pay = 'account:capital:pay'
const repay = 'account:capital:repay'
const subscribe = 'account:capital:subscribe'
const withdraw = 'account:capital:withdraw'
const withdrawOwn = 'account:own:withdraw'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Drawer>({
    on: draw,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'a member draws only on their own account', fix: 'Sign in as the member who draws.' },
  }),
  rule<Drawer>({
    on: draw,
    when: (s) => s.status.eq('active'),
    refuse: { reason: 'only an active member draws', fix: 'Draw as an active member.' },
  }),
  rule<Drawer>({
    on: draw,
    when: (s) => s.account.exists(),
    refuse: { reason: 'the member holds no capital account', fix: 'Subscribe their shares first.' },
  }),
  rule<Drawer>({
    on: draw,
    when: (s) => s.frozen.ne(true),
    refuse: { reason: 'the member\'s capital account is frozen', fix: 'Draw nothing until it is repaid.' },
  }),
  rule<Drawer>({
    on: draw,
    when: (s) => s.amount.exists(),
    refuse: { reason: 'the entry records no draw of the member\'s', fix: 'Record the draw with its entry.' },
  }),
  rule<Drawer>({
    on: draw,
    when: (s) => s.allowance.exists().and(s.drawn.le(s.allowance)),
    refuse: { reason: 'the draw exceeds what is left of the member\'s draw limit', fix: 'Draw no more than is left of it.' },
  }),
  rule({
    on: draw,
    sqlOnly: 'several records: the entry\'s lines against the draw',
    refuse: { reason: 'the entry is not the draw: 455 debited and 512 credited by it, nothing else', fix: 'Post the draw alone.' },
  }),
  rule<Payer>({
    on: pay,
    when: (s) => s.subscription.exists(),
    refuse: { reason: 'the member has no subscription to pay', fix: 'Pay in on a member\'s subscription.' },
  }),
  rule<Payer>({
    on: pay,
    when: (s) => s.amount.exists(),
    refuse: { reason: 'the entry records no payment from the bank on the subscription', fix: 'Record the payment with its entry.' },
  }),
  rule<Payer>({
    on: pay,
    when: (s) => s.unpaid.ge(0),
    refuse: { reason: 'the payment exceeds what the member owes on their subscription', fix: 'Pay in no more than they owe.' },
  }),
  rule({
    on: pay,
    sqlOnly: 'several records: the entry\'s lines against what paying posts',
    refuse: { reason: 'the entry is not the payment: 512 debited and 4562 credited, 1012 debited and the capital account credited, nothing else', fix: 'Post the payment alone.' },
  }),
  rule<Repayee>({
    on: repay,
    when: (s) => s.repayment.exists(),
    refuse: { reason: 'no such repayment', fix: 'Name a repayment drawn up for a departed member.' },
  }),
  rule<Repayee>({
    on: repay,
    when: (s) => s.paidBy.eq(s.entry),
    refuse: { reason: 'the repayment was paid by another write', fix: 'Pay a repayment not yet paid.' },
  }),
  rule<Repayee>({
    on: repay,
    when: (s) => s.due.le(s.today),
    refuse: { reason: 'the repayment has not fallen due', fix: 'Pay it from the day it falls due.' },
  }),
  rule({
    on: repay,
    sqlOnly: 'several records: the member\'s repayments before it',
    refuse: { reason: 'an earlier repayment comes first', fix: 'Pay the member\'s repayments in their turn.' },
  }),
  rule({
    on: repay,
    sqlOnly: 'several records: the entry\'s lines against the repayment',
    refuse: { reason: 'the entry is not the repayment: 4567 debited and 512 credited by it, nothing else', fix: 'Post the repayment alone.' },
  }),
  rule<Subscriber>({
    on: subscribe,
    when: (s) => s.member.exists(),
    refuse: { reason: 'the subscriber is no member', fix: 'Admit them first.' },
  }),
  rule<Subscriber>({
    on: subscribe,
    when: (s) => s.status.eq('active'),
    refuse: { reason: 'only a member admitted subscribes', fix: 'Subscribe as the write that follows an admission.' },
  }),
  rule<Subscriber>({
    on: subscribe,
    when: (s) => s.shares.ne(0),
    refuse: { reason: 'the subscriber holds no shares to subscribe', fix: 'Admit them with their shares.' },
  }),
  rule<Subscriber>({
    on: subscribe,
    when: (s) => s.flaw.exists().not(),
    refuse: { reason: 'the shares are not sound on the terms of the day', fix: 'Subscribe at least the minimum, its month open.' },
  }),
  rule<Subscriber>({
    on: subscribe,
    when: (s) => s.subscription.exists().and(s.subscribed.eq(s.entry)).and(s.held.eq(s.account)),
    refuse: { reason: 'the entry is not the member\'s subscription', fix: 'Make their one subscription by this write.' },
  }),
  rule<Subscriber>({
    on: subscribe,
    when: (s) => s.bought.eq(s.shares).and(s.cost.eq(s.due)),
    refuse: { reason: 'the subscription is not the member\'s shares at the share\'s value', fix: 'Subscribe exactly their shares at the value of the day.' },
  }),
  rule({
    on: subscribe,
    sqlOnly: 'another feat\'s record: the capital account in account\'s chart, held by the member under 1013',
    refuse: { reason: 'the account is no capital account of the member\'s under 1013', fix: 'Subscribe on the account opened for them.' },
  }),
  rule({
    on: subscribe,
    sqlOnly: 'several records: the entry\'s lines against the subscription',
    refuse: { reason: 'the entry is not the subscription: 4562 debited and 1012 credited by it, nothing else', fix: 'Post the subscription alone.' },
  }),
  rule<Leaver>({
    on: [withdraw, withdrawOwn],
    when: (s) => s.member.exists(),
    refuse: { reason: 'no such member', fix: 'Name a member who left.' },
  }),
  rule<Leaver>({
    on: [withdraw, withdrawOwn],
    when: (s) => s.status.eq('exited'),
    refuse: { reason: 'only the capital of a member who left is withdrawn', fix: 'Withdraw it once they have left.' },
  }),
  rule<Leaver>({
    on: [withdraw, withdrawOwn],
    when: (s) => s.action.ne('account:own:withdraw').or(s.exit.eq('withdrew')),
    refuse: { reason: 'the member left by exclusion, not by their own withdrawal', fix: 'Withdraw their capital by account:capital:withdraw, citing the motion that excluded them.' },
  }),
  rule<Leaver>({
    on: [withdraw, withdrawOwn],
    when: (s) => s.terms.exists(),
    refuse: { reason: 'no terms govern the day they exited', fix: 'Adopt capital terms for that day.' },
  }),
  rule<Leaver>({
    on: [withdraw, withdrawOwn],
    when: (s) => s.withdrawal.exists().and(s.withdrawn.eq(s.entry)),
    refuse: { reason: 'the entry is not the member\'s withdrawal', fix: 'Make their one withdrawal by this write.' },
  }),
  rule({
    on: [withdraw, withdrawOwn],
    sqlOnly: 'several records: the balances of the member\'s capital accounts, from the journal\'s lines',
    refuse: { reason: 'the member\'s capital accounts still hold capital', fix: 'Move all they hold to 4567.' },
  }),
  rule<Leaver>({
    on: [withdraw, withdrawOwn],
    when: (s) => s.unpaid.in([0]),
    refuse: { reason: 'what the member had not paid of their subscription is not cancelled', fix: 'Cancel what is left to pay.' },
  }),
  rule({
    on: [withdraw, withdrawOwn],
    sqlOnly: 'several records: the entry\'s lines against the capital moved and cancelled',
    refuse: { reason: 'the entry is not the withdrawal: the capital accounts debited and 4567 credited, 1012 debited and 4562 credited by what is cancelled, nothing else', fix: 'Post the withdrawal alone.' },
  }),
  rule({
    on: [withdraw, withdrawOwn],
    sqlOnly: 'several records: the repayments drawn up against what the entry owes',
    refuse: { reason: 'the repayments drawn up are not the terms\' number adding up to what is owed', fix: 'Draw up the repayments the terms say.' },
  }),
  rule({
    on: [withdraw, withdrawOwn],
    sqlOnly: 'another feat\'s records: the circles of every capital account the member holds',
    refuse: { reason: 'the member holds capital accounts in several circles: a withdrawal changes accounts of one circle, so the circle it names covers them all', fix: 'Keep the member\'s capital accounts in one circle before withdrawing them.' },
  }),
  rule({
    on: [withdraw, withdrawOwn],
    sqlOnly: 'another feat\'s records: the circle of every capital account the member holds against the circle the payload names',
    refuse: { reason: 'the withdrawal names another circle than the member\'s capital accounts', fix: 'Name the circle of the capital accounts it withdraws.' },
  }),
]
