import { rule, type Day, type Declared } from '@cella/org-models'

// Account's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the books, so a rule reads that, the payload and who wrote it
// when. Whether a freeze names exactly the accounts its holder holds, of
// one circle, the circle it names, and whether terms are what their rule
// marks, read several records or another slice's: those rules are SQL's
// alone.

// What a period's guards judge (`account.closes`, `account.opens`): the
// month the payload names, as the write leaves it, every field of it null
// where there is none, and the books' periods.
export interface Perioded {
  month: string | null
  closed: Day | null
  // The first day after it.
  end: Day | null
  // How many periods before it are still open.
  earlier: number
  // How many periods the books hold, and how many months they span from
  // the first to the last.
  held: number
  spanned: number
  today: Day
}

// What `account.freezes` judges: the holder the payload names, and how
// many of their accounts the write left unfrozen.
export interface Freezing {
  holder: string | null
  unfrozen: number
}

// What `account.owns` judges: whose capital the payload names, its
// holder or its member, and who writes.
export interface Owning {
  whose: string | null
  actor: string | null
}

// What `account.adopts` judges: the terms copying the rule the payload
// names, as the write leaves them, every field of them null where there
// are none, the terms the payload names, and the months after an exit
// they repay a departing associate by.
export interface Adopting {
  id: string | null
  terms: string | null
  adopted: Day | null
  span: number | null
  today: Day
}

const close = 'account:period:close'
const open = 'account:period:open'
const freeze = 'account:account:freeze'
const ownFreeze = 'account:own:freeze'
const ownWithdraw = 'account:own:withdraw'
const adopt = 'account:terms:adopt'

// `account.owns`' rule, the rule it names: the capital is the actor's own.
export const owns: Declared[] = [
  rule<Owning>({
    on: [ownFreeze, ownWithdraw],
    when: (s) => s.whose.eq(s.actor),
    refuse: { reason: 'a member freezes and withdraws their own capital alone', fix: 'Sign in as the member whose capital it is.' },
  }),
]

// In the order each guard tries them: the first that refuses says why.
// That a freeze or a withdrawal of capital is the actor's own is
// `account.owns`', a second guard on the member's own freeze, which
// names its own rule, `owns`; `account.freezes` names every other.
export const rules = [
  rule<Perioded>({
    on: [close, open],
    when: (s) => s.month.exists(),
    refuse: { reason: 'no such period', fix: 'Name a month the books hold.' },
  }),
  rule<Perioded>({
    on: close,
    when: (s) => s.closed.eq(s.today),
    refuse: { reason: 'the write did not close the period on its day', fix: 'Close an open period.' },
  }),
  rule<Perioded>({
    on: close,
    when: (s) => s.closed.ge(s.end),
    refuse: { reason: 'a period closes once it is over', fix: 'Close it from the first day after it.' },
  }),
  rule<Perioded>({
    on: close,
    when: (s) => s.earlier.eq(0),
    refuse: { reason: 'a period closes after the periods before it', fix: 'Close the earliest open period first.' },
  }),
  rule<Perioded>({
    on: open,
    when: (s) => s.held.eq(s.spanned),
    refuse: { reason: 'the periods follow one another with no gap', fix: 'Open the month after the latest, or before the first.' },
  }),
  rule<Freezing>({
    on: [freeze, ownFreeze],
    when: (s) => s.holder.exists(),
    refuse: { reason: 'a freeze names whose accounts it freezes', fix: 'Name the holder.' },
  }),
  rule<Freezing>({
    on: [freeze, ownFreeze],
    when: (s) => s.unfrozen.eq(0),
    refuse: { reason: 'an account the holder holds is not frozen', fix: 'Freeze every account they hold.' },
  }),
  rule({
    on: [freeze, ownFreeze],
    sqlOnly: 'several records: the codes of every account the holder holds against those the payload names',
    refuse: { reason: 'the freeze names other accounts than those the holder holds', fix: 'Name every account they hold, and no other.' },
  }),
  rule({
    on: [freeze, ownFreeze],
    sqlOnly: 'several records: the circles of every account the holder holds',
    refuse: { reason: 'the holder holds accounts in several circles: a freeze changes accounts of one circle, so the circle it names covers them all', fix: 'Keep the holder\'s accounts in one circle before freezing them.' },
  }),
  rule({
    on: [freeze, ownFreeze],
    sqlOnly: 'several records: the circle of every account the holder holds against the circle the payload names',
    refuse: { reason: 'the freeze names another circle than its accounts\'', fix: 'Name the circle of the accounts it freezes.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no terms copy the rule', fix: 'Name a capital rule the members adopted.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.eq(s.terms).and(s.adopted.eq(s.today)),
    refuse: { reason: 'the write did not adopt the terms on its day', fix: 'Adopt the terms the payload names.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'another slice\'s record: the values the capital rule marks, read from the policy register by account.capital',
    refuse: { reason: 'the terms are not what their rule marks', fix: 'Copy the rule\'s values as it marks them.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.span.le(60),
    refuse: { reason: 'a SCOP repays a departing associate within five years', fix: 'Repay within 60 months of the exit.' },
  }),
  ...owns,
]
