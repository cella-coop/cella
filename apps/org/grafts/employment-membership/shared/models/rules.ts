import { rule, type Day } from '@cella/org-models'

// Employment-membership's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in
// `server/drivers/pg/001-employment-membership.sql` are the authority, run by the
// notary; its pg driver lists them and compiles each rule to the `WHEN`
// its guard refuses under, and its conformance test holds the two equal,
// and refusing and allowing alike. A guard judges a write as it leaves
// the record, so a rule reads that, the payload and who wrote it when.
// Each rule refuses in the words its guard says, its reason and its fix,
// each `{field}` the value it read.

// What `employment_membership.serves` judges: the worker the applicant
// is, every field of it null where there is none, and the day.
export interface Serving {
  worker: string | null
  start: Day | null
  until: Day | null
  // A year after the hire, the first day they may apply.
  joins: Day | null
  // A year before the verdict date.
  yearAgo: Day
  today: Day
}

// What `employment_membership.opens` judges: the candidacy the payload
// names, as the write leaves it, the worker and the member it is, each
// null where there is none, and who wrote it when.
export interface Opening {
  // The worker the payload names, and the one employed.
  worker: string | null
  employee: string | null
  start: Day | null
  // Their membership's status and the day they applied.
  status: string | null
  applied: Day | null
  // The candidacy: its worker, the day it opened, its span and shares.
  candidacy: string | null
  opened: Day | null
  from: Day | null
  to: Day | null
  shares: number | null
  // What the payload names of it.
  askedFrom: Day | null
  askedTo: Day | null
  asked: number | null
  actor: string | null
  today: Day
  // The day before the verdict date.
  eve: Day
}

const apply = 'membership:member:apply'
const open = 'employment-membership:candidacy:open'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Serving>({
    on: apply,
    when: (s) => s.worker.exists(),
    refuse: { reason: 'the applicant is no worker: an employee applies to join', fix: 'Apply once employed.' },
  }),
  rule<Serving>({
    on: apply,
    when: (s) => s.until.exists().not().or(s.until.ge(s.today)),
    refuse: { reason: 'the applicant\'s contract ended on {until}: an employee applies to join', fix: 'Apply while employed.' },
  }),
  rule<Serving>({
    on: apply,
    when: (s) => s.start.le(s.yearAgo),
    refuse: { reason: 'the applicant was hired on {start}: an employee applies to join after a year\'s employment, from {joins}', fix: 'Apply a year after the hire.' },
  }),
  rule<Opening>({
    on: open,
    when: (s) => s.worker.eq(s.actor),
    refuse: { reason: 'a worker opens their own candidacy alone, on their application', fix: 'Open your own.' },
  }),
  rule<Opening>({
    on: open,
    when: (s) => s.employee.exists(),
    refuse: { reason: 'a candidate is a worker', fix: 'Open a worker\'s candidacy.' },
  }),
  rule<Opening>({
    on: open,
    when: (s) => s.status.in(['active', 'suspended', 'exited']).not(),
    refuse: { reason: 'the candidate is {status} as a member: a candidate is not yet one', fix: 'Open the candidacy of one who has applied and is not yet admitted.' },
  }),
  rule<Opening>({
    on: open,
    when: (s) => s.applied.eq(s.today),
    refuse: { reason: 'a candidacy opens on an application, the day it is made', fix: 'Apply to join today.' },
  }),
  rule<Opening>({
    on: open,
    when: (s) => s.candidacy.exists().and(s.opened.eq(s.today)),
    refuse: { reason: 'the candidacy was not opened by this write', fix: 'Open the candidacy in the write that names it.' },
  }),
  rule<Opening>({
    on: open,
    when: (s) => s.from.eq(s.askedFrom).and(s.to.eq(s.askedTo)).and(s.shares.eq(s.asked)),
    refuse: { reason: 'the candidacy is not what the write names', fix: 'Open it as the write names it.' },
  }),
  rule<Opening>({
    on: open,
    when: (s) => s.from.eq(s.start).and(s.to.eq(s.eve)),
    refuse: { reason: 'a candidacy runs from the hire on {start} to the day before the application', fix: 'Open it from the hire to the day before.' },
  }),
]
