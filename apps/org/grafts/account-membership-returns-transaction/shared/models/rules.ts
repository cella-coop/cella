import { rule, type Day } from '@cella/org-models'

// Account-membership-returns-transaction's rules, declared once as data
// (architecture.md, "Rules, enforced twice"). Its guards in `server/drivers/pg/` are
// the authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. What an
// entry's lines post, and the interest on capital against the journal's
// capital, read several records: that rule, and the interest guard whole,
// are SQL's alone.

// What `account_membership_returns_transaction.employs` judges: the
// member's part of the distribution as the split gives it, their credit
// as the write leaves it, and the capital account it credits, each null
// where there is none, with the entry the payload names.
export interface Employing {
  member: string | null
  entry: string | null
  // The split's worker, where their part buys shares, its shares, its
  // capital and the day it is blocked until.
  split: string | null
  shares: number | null
  capital: number | null
  until: Day | null
  // The credit's member, its entry, shares, amount and blocked day.
  credit: string | null
  credited: string | null
  bought: number | null
  amount: number | null
  blocked: Day | null
  // The account the credit names: its code, holder, parent and whether
  // it is frozen.
  account: string | null
  holder: string | null
  parent: string | null
  // The code of the parent every member's capital account sits under, in
  // the jurisdiction's chart (`account.code('paid-capital')`).
  under: string | null
  frozen: boolean | null
}

const employ = 'returns:part:employ'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Employing>({
    on: employ,
    when: (s) => s.split.exists(),
    refuse: { reason: 'the member\'s part of the distribution buys no shares', fix: 'Employ a part that buys shares.' },
  }),
  rule<Employing>({
    on: employ,
    when: (s) => s.credit.exists().and(s.credited.eq(s.entry)),
    refuse: { reason: 'this write credited the member no shares', fix: 'Credit the shares in the write that employs the part.' },
  }),
  rule<Employing>({
    on: employ,
    when: (s) => s.bought.eq(s.shares).and(s.amount.eq(s.capital)).and(s.blocked.eq(s.until)),
    refuse: { reason: 'the credit is not the shares its terms give, at their value, blocked until the day the law sets', fix: 'Credit what the split gives.' },
  }),
  rule<Employing>({
    on: employ,
    when: (s) => s.account.exists().and(s.holder.eq(s.member)).and(s.parent.eq(s.under)).and(s.frozen.eq(false)),
    refuse: { reason: 'the account is no open capital account of the member', fix: 'Credit their capital account under the members\' paid capital, not frozen.' },
  }),
  rule({
    on: employ,
    sqlOnly: 'several records: the entry\'s lines, against the work share debited and the capital account credited',
    refuse: { reason: 'the entry does not post exactly the shares the part buys', fix: 'Post the work share owed debited and their capital account credited, and no other line.' },
  }),
]
