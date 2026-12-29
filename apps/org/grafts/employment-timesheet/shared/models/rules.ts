import { rule, type Day } from '@cella/org-models'

// Employment-timesheet's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guard in `server/drivers/pg/004-whose.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike.
// Each rule refuses in the words its guard says, its reason and its fix,
// each `{field}` the value it read.

// What a log's guard judges: the day the payload names, and the
// employment of the worker it names, each null where there is none: no
// worker, no start, and the rule is unknown, refusing nothing, since an
// entry of no worker's is membership-timesheet's to judge.
export interface Logging {
  day: Day | null
  start: Day | null
  until: Day | null
}

const log = 'timesheet:entry:log'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Logging>({
    on: log,
    when: (s) => s.start.le(s.day).and(s.until.exists().not().or(s.until.ge(s.day))),
    refuse: { reason: 'the worker is not employed on {day}', fix: 'Log a day of your employment.' },
  }),
]
