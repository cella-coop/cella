import { rule, type Day } from '@cella/org-models'

// Timesheet's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the record, so a rule reads that, the payload and who wrote it
// when.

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
  entry: string | null
  member: string | null
  actor: string | null
}

const log = 'timesheet:entry:log'
const correct = 'timesheet:entry:correct'
const submit = 'timesheet:period:submit'
const approve = 'timesheet:period:approve'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Logging>({
    on: log,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'an entry is its worker\'s own time', fix: 'Sign in as the worker who worked it.' },
  }),
  rule<Logging>({
    on: log,
    when: (s) => s.day.le(s.today),
    refuse: { reason: 'an entry is on a day that has come', fix: 'Log it today or earlier.' },
  }),
  rule<Submitting>({
    on: submit,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'a month is submitted by its member alone', fix: 'Sign in as the member whose month it is.' },
  }),
  rule<Submitting>({
    on: submit,
    when: (s) => s.period.exists().and(s.submitted.exists()),
    refuse: { reason: 'the write did not submit the month', fix: 'Submit a month that holds time.' },
  }),
  rule<Submitting>({
    on: submit,
    when: (s) => s.entries.ne(0),
    refuse: { reason: 'a month is submitted with time in it', fix: 'Log time in it first.' },
  }),
  rule<Approving>({
    on: approve,
    when: (s) => s.member.exists(),
    refuse: { reason: 'no such month', fix: 'Name a month its member logged time in.' },
  }),
  rule<Approving>({
    on: approve,
    when: (s) => s.approved.eq(s.today).and(s.approver.eq(s.actor)),
    refuse: { reason: 'the write did not approve the month, by its actor on its day', fix: 'Approve a submitted month.' },
  }),
  rule<Approving>({
    on: approve,
    when: (s) => s.approver.ne(s.member),
    refuse: { reason: 'a member may not approve their own time', fix: 'Ask another approver.' },
  }),
  rule<Approving>({
    on: approve,
    when: (s) => s.approved.ge(s.end),
    refuse: { reason: 'a month is approved once it is over', fix: 'Approve it from the first day after it.' },
  }),
  rule<Correcting>({
    on: correct,
    when: (s) => s.entry.exists(),
    refuse: { reason: 'no such entry', fix: 'Name an entry the coop holds.' },
  }),
  rule<Correcting>({
    on: correct,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'an entry is corrected by its worker alone', fix: 'Sign in as the worker who logged it.' },
  }),
]
