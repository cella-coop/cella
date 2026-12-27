import { rule, type Day } from '@cella/org-models'

// Returns' rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the record, so a rule reads that, the payload and the day it was
// written. What a split's shares and parts hold against its surplus and
// the law's floors, which terms govern a year, and which distributions
// are approved read several records, and terms' weights are percents in
// hundredths, never whole: those rules are SQL's alone. Each rule
// refuses in the words its guard says, its reason and its fix, a
// `{field}` in them the value read, and never names a member
// (architecture/record-changes.md, "Conformance").

// What a distribution's guards judge: the distribution the payload
// names, as the write leaves it, every field of it null where there is
// none.
export interface Distributing {
  // The distribution the payload names, and the year: a draft's as it
  // names it, another's as the distribution holds it.
  named: string | null
  year: number | null
  id: string | null
  approved: Day | null
  distributed: Day | null
  // The first day after its year.
  end: Day | null
  // Its surplus, and the one the payload names, in minor units.
  surplus: number | null
  amount: number | null
  today: Day
  // What the rules SQL alone judges read, to say why they refuse: its
  // shares' percents summed, their amounts summed in minor units, and the
  // first kind of share off its percent.
  percents: string | null
  shared: string | null
  off: string | null
}

// What `returns.adopts` judges: the terms copied from the rule the
// payload names, as the write leaves them, every field null where there
// are none, and the rule and the terms the payload names.
export interface Adopting {
  policy: string | null
  id: string | null
  adopted: Day | null
  terms: string | null
  today: Day
  // What the rules SQL alone judges read, to say why they refuse: the
  // terms' weights summed, and the first approved year they would govern.
  weighed: string | null
  governs: string | null
}

const draft = 'returns:distribution:draft'
const approve = 'returns:distribution:approve'
const distribute = 'returns:distribution:distribute'
const employ = 'returns:part:employ'
const adopt = 'returns:terms:adopt'

// The distribution an approval, a distribution or an employment names is
// there; a draft's is not yet approved; and a distribution's is: the
// handlers refuse a write that breaks one in these words before anything
// is written.
export const held = rule<Distributing>({
  on: [approve, distribute, employ],
  when: (s) => s.id.exists(),
  refuse: { reason: 'no distribution {named}', fix: 'Name a year the coop drafted a distribution for.' },
})

export const undecided = rule<Distributing>({
  on: draft,
  when: (s) => s.approved.exists().not(),
  refuse: { reason: '{id} was approved on {approved}', fix: 'Draft a year not yet approved.' },
})

export const ratified = rule<Distributing>({
  on: distribute,
  when: (s) => s.approved.exists(),
  refuse: { reason: '{id} is not approved by the assembly', fix: 'Approve it by motion first.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Distributing>({
    on: draft,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no distribution for {year}', fix: 'Name a year the coop drafted a distribution for.' },
  }),
  held,
  undecided,
  rule<Distributing>({
    on: draft,
    when: (s) => s.surplus.eq(s.amount),
    refuse: { reason: '{id} was not drafted by this write', fix: 'Draft the surplus the payload names.' },
  }),
  rule({
    on: draft,
    sqlOnly: 'several records: the adopted terms governing the year, by returns.terms_for',
    refuse: { reason: '{year} has no adopted terms dividing its work share', fix: 'Adopt terms by motion first.' },
  }),
  rule({
    on: draft,
    sqlOnly: 'several records: the distribution\'s shares and their percents',
    refuse: { reason: '{id}\'s shares make {percents} % of its surplus, not 100 %', fix: 'Split the whole surplus, 100 %.' },
  }),
  rule<Distributing>({
    on: approve,
    when: (s) => s.approved.eq(s.today),
    refuse: { reason: '{id} was not approved by this write', fix: 'Approve a drafted distribution.' },
  }),
  rule<Distributing>({
    on: approve,
    when: (s) => s.today.ge(s.end),
    refuse: { reason: '{year} is not over', fix: 'Approve it once its year is over.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the distribution\'s shares against its surplus',
    refuse: { reason: '{id}\'s shares make {shared} cents, not its surplus of {surplus}', fix: 'Draft the split again.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: each of the distribution\'s shares against its percent of the surplus',
    refuse: { reason: '{id}\'s {off} share is not its percent of the surplus', fix: 'Draft the split again.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the work share, by returns.share_of, against the surplus',
    refuse: { reason: '{id}\'s work share is under 25 % of the surplus (loi 78-763, art. 33, 3°)', fix: 'Raise the work share.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the interest on capital and the reserves\' shares, by returns.share_of',
    refuse: { reason: '{id}\'s interest on capital exceeds what it puts in reserve (loi 78-763, art. 33, 4°)', fix: 'Lower the interest, or raise the reserves.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the interest on capital and the work share, by returns.share_of',
    refuse: { reason: '{id}\'s interest on capital exceeds the work share (loi 78-763, art. 33, 4°)', fix: 'Lower the interest, or raise the work share.' },
  }),
  ratified,
  rule<Distributing>({
    on: distribute,
    when: (s) => s.distributed.eq(s.today),
    refuse: { reason: '{id} was not distributed by this write', fix: 'Distribute an approved distribution.' },
  }),
  rule<Distributing>({
    on: employ,
    when: (s) => s.distributed.exists(),
    refuse: { reason: '{id} is not distributed', fix: 'Distribute it first.' },
  }),
  rule({
    on: employ,
    sqlOnly: 'several records: the distribution\'s parts, for the worker the payload names',
    refuse: { reason: 'the member has no part in {id}', fix: 'Name a member it gives a part.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no terms copy {policy}', fix: 'Name a rule the coop adopted.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.eq(s.terms).and(s.adopted.eq(s.today)),
    refuse: { reason: '{id} were not adopted by this write', fix: 'Adopt the terms the payload names.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'the terms\' weights are percents in hundredths, and a rule reads whole numbers alone',
    refuse: { reason: '{id} divide {weighed} % of the work share, not 100 %', fix: 'Weigh salary, hours and equal to 100 %.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the distributions of the years the terms would govern',
    refuse: { reason: '{id} would govern {governs}, whose distribution is approved', fix: 'Adopt terms from a year not yet approved.' },
  }),
]
