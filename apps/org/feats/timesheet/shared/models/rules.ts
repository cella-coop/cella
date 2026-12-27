import { rule, type Day } from '@cella/org-models'

// Timesheet's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the record, so a rule reads that, the payload and who wrote it
// when. Each rule refuses in the words its guard says, its reason and its
// fix, a `{field}` in them the value read, and never names the member
// (architecture/record-changes.md, "Conformance").

// What `timesheet.logs` judges: the entry the payload names.
export interface Logging {
  member: string | null
  day: Day | null
  actor: string | null
  today: Day
}

// What `timesheet.submits` judges: the month the payload names, as the
// write leaves it, every field of it null where there is none.
export interface Submitting {
  member: string | null
  // The month and the circle the payload names.
  month: string | null
  circle: string | null
  actor: string | null
  // Its member, where the month is there.
  period: string | null
  submitted: Day | null
  // Its entries with time in them.
  entries: number | null
}

// What `timesheet.approves` judges: the month the payload names, as the
// write leaves it, every field of it null where there is none.
export interface Approving {
  // The month and the circle the payload names.
  month: string | null
  circle: string | null
  member: string | null
  approved: Day | null
  approver: string | null
  // The first day after it.
  end: Day | null
  actor: string | null
  today: Day
}

// What `timesheet.corrects` judges: the entry the payload names, every
// field of it null where there is none. The payload commits to the
// minutes, so that a correction lowers them is `timesheet.lowers`', a
// trigger's.
export interface Correcting {
  // The entry the payload names, by its id as named.
  named: string | null
  entry: string | null
  member: string | null
  actor: string | null
}

const log = 'timesheet:entry:log'
const correct = 'timesheet:entry:correct'
const submit = 'timesheet:period:submit'
const approve = 'timesheet:period:approve'

// The month an approval names is there, and the entry a correction
// names: its handlers refuse an approval of a month that is not, and a
// correction of an entry that is not, in these words before evolve.
export const sheeted = rule<Approving>({
  on: approve,
  when: (s) => s.member.exists(),
  refuse: { reason: 'the member has no timesheet for {month} in {circle}', fix: 'Name a month its member logged time in.' },
})

export const entered = rule<Correcting>({
  on: correct,
  when: (s) => s.entry.exists(),
  refuse: { reason: 'no entry {named}', fix: 'Name an entry the coop holds.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Logging>({
    on: log,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'the actor may not log time for another member', fix: 'Sign in as the worker who worked it.' },
  }),
  rule<Logging>({
    on: log,
    when: (s) => s.day.le(s.today),
    refuse: { reason: 'an entry for {day} is in the future', fix: 'Log it {today} or earlier.' },
  }),
  rule<Submitting>({
    on: submit,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'the actor may not submit another member\'s time', fix: 'Sign in as the member whose month it is.' },
  }),
  rule<Submitting>({
    on: submit,
    when: (s) => s.period.exists().and(s.submitted.exists()),
    refuse: { reason: 'the member\'s {month} in {circle} was not submitted by this write', fix: 'Submit a month that holds time.' },
  }),
  rule<Submitting>({
    on: submit,
    when: (s) => s.entries.ne(0),
    refuse: { reason: 'the member\'s {month} in {circle} has no time in it', fix: 'Log time in it first.' },
  }),
  sheeted,
  rule<Approving>({
    on: approve,
    when: (s) => s.approved.eq(s.today).and(s.approver.eq(s.actor)),
    refuse: { reason: 'the member\'s {month} in {circle} was not approved by this write', fix: 'Approve a submitted month.' },
  }),
  rule<Approving>({
    on: approve,
    when: (s) => s.approver.ne(s.member),
    refuse: { reason: 'the member may not approve their own time', fix: 'Ask another approver.' },
  }),
  rule<Approving>({
    on: approve,
    when: (s) => s.approved.ge(s.end),
    refuse: { reason: '{month} is not over', fix: 'Approve it from {end}.' },
  }),
  entered,
  rule<Correcting>({
    on: correct,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'the actor may not correct another member\'s time', fix: 'Sign in as the worker who logged it.' },
  }),
]
