import { refusing, type Columns } from '@cella/org-db'
import { rules, type Written } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in expense's guards
// (`core/sql/001-expense.sql`): the expense as `e`, the payload as `x`,
// and the notary's actor and verdict date. A column never null once the
// expense exists, which the first rule holds, compares with `=`.
export const columns: Columns<Written> = {
  id: { sql: 'e.id' },
  member: { sql: 'e.member', notNull: true },
  day: { sql: 'e.day', notNull: true, type: 'date' },
  status: { sql: 'e.status', notNull: true },
  submitted: { sql: 'e.submitted' },
  decided: { sql: 'e.decided' },
  decider: { sql: 'e.decider' },
  reimbursed: { sql: 'e.reimbursed' },
  currency: { sql: 'e.currency', notNull: true },
  total: { sql: 'expense.total(e)', notNull: true },
  paid: { sql: 'x.currency', notNull: true },
  amount: { sql: 'x.amount' },
  to: { sql: 'x.status', notNull: true },
  actor: { sql: 'cella.actor()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// The `WHEN`s of the guard on `op`, in order: each rule judging it,
// compiled to the SQL it refuses under.
export const guard = (op: string, over: Columns<Written> = columns): string[] =>
  rules.filter((r) => r.on.includes(op)).map((r) => refusing(r, over))
