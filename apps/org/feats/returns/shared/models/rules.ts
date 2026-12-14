import { rule, type Day } from '@cella/org-models'

// Returns' rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the record, so a rule reads that, the payload and the day it was
// written. What a split's shares and parts hold against its surplus and
// the law's floors, which terms govern a year, and which distributions
// are approved read several records, and terms' weights are percents in
// hundredths, never whole: those rules are SQL's alone.

// What a distribution's guards judge: the distribution the payload
// names, as the write leaves it, every field of it null where there is
// none.
export interface Distributing {
  id: string | null
  approved: Day | null
  distributed: Day | null
  // The first day after its year.
  end: Day | null
  // Its surplus, and the one the payload names, in minor units.
  surplus: number | null
  amount: number | null
  today: Day
}

// What `returns.adopts` judges: the terms copied from the rule the
// payload names, as the write leaves them, every field null where there
// are none, and the terms the payload names.
export interface Adopting {
  id: string | null
  adopted: Day | null
  terms: string | null
  today: Day
}

const draft = 'returns:distribution:draft'
const approve = 'returns:distribution:approve'
const distribute = 'returns:distribution:distribute'
const employ = 'returns:part:employ'
const adopt = 'returns:terms:adopt'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Distributing>({
    on: [draft, approve, distribute, employ],
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such distribution', fix: 'Name a year the coop drafted a distribution for.' },
  }),
  rule<Distributing>({
    on: draft,
    when: (s) => s.approved.exists().not(),
    refuse: { reason: 'the distribution is approved already', fix: 'Draft a year not yet approved.' },
  }),
  rule<Distributing>({
    on: draft,
    when: (s) => s.surplus.eq(s.amount),
    refuse: { reason: 'the write did not draft the distribution', fix: 'Draft the surplus the payload names.' },
  }),
  rule({
    on: draft,
    sqlOnly: 'several records: the adopted terms governing the year, by returns.terms_for',
    refuse: { reason: 'the year has no adopted terms dividing its work share', fix: 'Adopt terms by motion first.' },
  }),
  rule({
    on: draft,
    sqlOnly: 'several records: the distribution\'s shares and their percents',
    refuse: { reason: 'the shares do not make the whole surplus', fix: 'Split the whole surplus, 100 %.' },
  }),
  rule<Distributing>({
    on: approve,
    when: (s) => s.approved.eq(s.today),
    refuse: { reason: 'the write did not approve the distribution on its day', fix: 'Approve a drafted distribution.' },
  }),
  rule<Distributing>({
    on: approve,
    when: (s) => s.today.ge(s.end),
    refuse: { reason: 'the distribution\'s year is not over', fix: 'Approve it once its year is over.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the distribution\'s shares against its surplus',
    refuse: { reason: 'the shares do not add up to the surplus', fix: 'Draft the split again.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: each of the distribution\'s shares against its percent of the surplus',
    refuse: { reason: 'a share is not its percent of the surplus', fix: 'Draft the split again.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the work share, by returns.share_of, against the surplus',
    refuse: { reason: 'the work share is under 25 % of the surplus (loi 78-763, art. 33, 3°)', fix: 'Raise the work share.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the interest on capital and the reserves\' shares, by returns.share_of',
    refuse: { reason: 'the interest on capital exceeds what it puts in reserve (loi 78-763, art. 33, 4°)', fix: 'Lower the interest, or raise the reserves.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the interest on capital and the work share, by returns.share_of',
    refuse: { reason: 'the interest on capital exceeds the work share (loi 78-763, art. 33, 4°)', fix: 'Lower the interest, or raise the work share.' },
  }),
  rule<Distributing>({
    on: distribute,
    when: (s) => s.approved.exists(),
    refuse: { reason: 'the distribution is not approved by the assembly', fix: 'Approve it by motion first.' },
  }),
  rule<Distributing>({
    on: distribute,
    when: (s) => s.distributed.eq(s.today),
    refuse: { reason: 'the write did not distribute the distribution on its day', fix: 'Distribute an approved distribution.' },
  }),
  rule<Distributing>({
    on: employ,
    when: (s) => s.distributed.exists(),
    refuse: { reason: 'the distribution is not distributed', fix: 'Distribute it first.' },
  }),
  rule({
    on: employ,
    sqlOnly: 'several records: the distribution\'s parts, for the worker the payload names',
    refuse: { reason: 'the worker has no part in the distribution', fix: 'Name a worker with a part in it.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no terms copy the rule', fix: 'Name a rule the coop adopted.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.eq(s.terms).and(s.adopted.eq(s.today)),
    refuse: { reason: 'the write did not adopt the terms', fix: 'Adopt the terms the payload names.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'the terms\' weights are percents in hundredths, and a rule reads whole numbers alone',
    refuse: { reason: 'the terms do not divide the whole work share', fix: 'Weigh salary, hours and equal to 100 %.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the distributions of the years the terms would govern',
    refuse: { reason: 'the terms would govern a year whose distribution is approved', fix: 'Adopt terms from a year not yet approved.' },
  }),
]
