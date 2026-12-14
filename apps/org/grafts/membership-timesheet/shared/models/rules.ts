import { rule } from '@cella/org-models'

// Membership-timesheet's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guard in `server/drivers/pg/002-whose.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike.

// What `membership_timesheet.whose` judges: the member whose entry the
// payload logs, their status null where they are no member.
export interface Logging {
  status: string | null
}

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Logging>({
    on: 'timesheet:entry:log',
    when: (s) => s.status.in(['suspended', 'exited']).not(),
    refuse: { reason: 'a member suspended or gone logs no time', fix: 'Log time for a member who is active, or a worker employed.' },
  }),
]
