import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Approving, Correcting, Logging, Submitting } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in timesheet's guards (`server/drivers/pg/`):
// the payload as `w`, the month as `s`, read from the sheet, or `p`, the
// entry as `e`, and the notary's actor and verdict date. A column never
// null once its record is there, which a rule before it holds, compares
// with `=`. So does an approver, which the rule before holds is the
// actor: where both are null it is no member's, never null, unknown in
// SQL and unequal in TypeScript, and neither refuses.

const logged: Columns<Logging> = {
  member: { sql: 'w.member' },
  day: { sql: 'w.day', type: 'date' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const submitted: Columns<Submitting> = {
  member: { sql: 'w.member' },
  month: { sql: 'w.month' },
  circle: { sql: 'w.circle' },
  actor: { sql: 'cella.actor()' },
  period: { sql: 's.member' },
  submitted: { sql: 's.submitted' },
  entries: { sql: 's.entries', notNull: true, type: 'number' },
}

const approved: Columns<Approving> = {
  month: { sql: 'w.month' },
  circle: { sql: 'w.circle' },
  member: { sql: 'p.member', notNull: true },
  approved: { sql: 'p.approved', type: 'date' },
  approver: { sql: 'p.approver', notNull: true },
  end: { sql: 'timesheet.period_end(p.month)', notNull: true, type: 'date' },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const corrected: Columns<Correcting> = {
  named: { sql: 'w.entry' },
  entry: { sql: 'e.id' },
  member: { sql: 'e.member' },
  actor: { sql: 'cella.actor()' },
}

// Every guard timesheet registers: its four from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards = [
  { fn: 'timesheet.logs', on: ['timesheet:entry:log'], columns: logged } satisfies Guard<Logging>,
  { fn: 'timesheet.submits', on: ['timesheet:period:submit'], columns: submitted } satisfies Guard<Submitting>,
  { fn: 'timesheet.approves', on: ['timesheet:period:approve'], columns: approved } satisfies Guard<Approving>,
  { fn: 'timesheet.corrects', on: ['timesheet:entry:correct'], columns: corrected } satisfies Guard<Correcting>,
  ...bodyGuards('timesheet'),
]
