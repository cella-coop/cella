import type { Columns, Guard } from '@cella/org-db'
import { bodyGuards } from '@cella/org-body/api'
import type { Written } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in expense's guards
// (`001-expense.sql`, beside this file): the expense as `e`, the payload
// as `x`, and the notary's actor and verdict date. A column never null once the
// expense exists, which the first rule holds, compares with `=`.
export const columns: Columns<Written> = {
  named: { sql: 'x.expense' },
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

// Every guard expense registers: its five from rules, and its body's
// three, SQL's alone, as every body's are.
export const guards: Guard<Written>[] = [
  { fn: 'expense.captures', on: ['expense:expense:capture'], columns },
  { fn: 'expense.updates', on: ['expense:expense:update'], columns },
  { fn: 'expense.submits', on: ['expense:expense:submit'], columns },
  { fn: 'expense.decides', on: ['expense:expense:approve', 'expense:expense:refuse'], columns },
  { fn: 'expense.reimburses', on: ['expense:expense:reimburse'], columns },
  ...bodyGuards('expense'),
]
