import { rule, type Day, type Declared } from '@cella/org-models'

// Account's rules, declared once as data (architecture/record-changes.md, "Rules,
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
// month the payload names, `named`, and that month as the write leaves
// it, every field of it null where there is none, and the books' periods.
export interface Perioded {
  named: string | null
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
// many of their accounts the write left unfrozen; and what its words
// name, the circles of the accounts the holder holds, in order, and the
// circle the payload names.
export interface Freezing {
  holder: string | null
  unfrozen: number
  circles: string | null
  circle: string | null
}

// What `account.owns` judges: whose capital the payload names, its
// holder or its member, and who writes.
export interface Owning {
  whose: string | null
  actor: string | null
}

// What `account.adopts` judges: the rule the payload names, the terms
// copying it, as the write leaves them, every field of them null where
// there are none, the terms the payload names, and the months after an
// exit they repay a departing associate by.
export interface Adopting {
  policy: string | null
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

// The month the payload names is a period the books hold: the close's
// and the open's handlers refuse one that is not in these words before
// its payload is built.
export const kept = rule<Perioded>({
  on: [close, open],
  when: (s) => s.month.exists(),
  refuse: { reason: 'no period {named}', fix: 'Name a month the books hold.' },
})

// In the order each guard tries them: the first that refuses says why.
// Each refuses in the words its guard says, its reason and its fix, a
// `{field}` in them the value read (architecture/record-changes.md, "Conformance").
// That a freeze or a withdrawal of capital is the actor's own is
// `account.owns`', a second guard on the member's own freeze, which
// names its own rule, `owns`; `account.freezes` names every other.
export const rules = [
  kept,
  rule<Perioded>({
    on: close,
    when: (s) => s.closed.eq(s.today),
    refuse: { reason: '{month} was not closed by this write', fix: 'Close an open period.' },
  }),
  rule<Perioded>({
    on: close,
    when: (s) => s.closed.ge(s.end),
    refuse: { reason: '{month} is not over until {end}', fix: 'Close it on {end} or later.' },
  }),
  rule<Perioded>({
    on: close,
    when: (s) => s.earlier.eq(0),
    refuse: { reason: '{month} closes after the periods before it, and {earlier} of them are open', fix: 'Close the earliest open period first.' },
  }),
  rule<Perioded>({
    on: open,
    when: (s) => s.held.eq(s.spanned),
    refuse: { reason: '{month} leaves a gap: the books would hold {held} periods over {spanned} months, and they follow one another with no gap', fix: 'Open the month after the latest, or before the first.' },
  }),
  rule<Freezing>({
    on: [freeze, ownFreeze],
    when: (s) => s.holder.exists(),
    refuse: { reason: 'a freeze names whose accounts it freezes', fix: 'Name the holder.' },
  }),
  rule<Freezing>({
    on: [freeze, ownFreeze],
    when: (s) => s.unfrozen.eq(0),
    refuse: { reason: 'an account the holder holds is not frozen ({unfrozen} in all)', fix: 'Freeze every account they hold.' },
  }),
  rule({
    on: [freeze, ownFreeze],
    sqlOnly: 'several records: the codes of every account the holder holds against those the payload names',
    refuse: { reason: 'the freeze names other accounts than those the holder holds', fix: 'Name every account they hold, and no other.' },
  }),
  rule({
    on: [freeze, ownFreeze],
    sqlOnly: 'several records: the circles of every account the holder holds',
    refuse: { reason: 'the holder holds accounts in several circles, {circles}: a freeze changes accounts of one circle, so the circle it names covers them all', fix: 'Keep the holder\'s accounts in one circle before freezing them.' },
  }),
  rule({
    on: [freeze, ownFreeze],
    sqlOnly: 'several records: the circle of every account the holder holds against the circle the payload names',
    refuse: { reason: 'the freeze names {circle}, another circle than its accounts\', {circles}', fix: 'Name the circle of the accounts it freezes.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no terms copy the rule {policy}', fix: 'Name a capital rule the members adopted.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.eq(s.terms).and(s.adopted.eq(s.today)),
    refuse: { reason: '{id} were not adopted by this write', fix: 'Adopt the terms the payload names.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'another slice\'s record: the values the capital rule marks, read from the policy register by account.capital',
    refuse: { reason: '{id} are not what {policy} marks', fix: 'Copy the rule\'s values as it marks them.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.span.le(60),
    refuse: { reason: '{id} repay a departing associate {span} months after the exit, and a SCOP repays within five years', fix: 'Repay within 60 months of the exit.' },
  }),
  ...owns,
]
