// The rule compiler: a rule compiles to the SQL its guard refuses under,
// the negation pushed to its comparisons, `=` between columns never null
// and CEL's equality, `IS NOT DISTINCT FROM`, where one may be.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { day, rule, type Day, type Fields, type Cond } from '@cella/org-models'
import { compiled, refusing, type Columns } from '../src/index.ts'

interface S {
  status: string
  decider: string | null
  amount: number | null
  label: string | null
  lines: { amount: number }[]
  spent: Day
  today: Day
  count: number
}

const columns: Columns<S> = {
  status: { sql: 'e.status', notNull: true },
  decider: { sql: 'e.decider' },
  amount: { sql: 'x.amount', type: 'number' },
  label: { sql: 'e.label' },
  lines: { from: 'expense.line l WHERE l.expense = e.id', fields: { amount: 'l.amount' } },
  spent: { sql: 'e.day', notNull: true, type: 'date' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
  count: { sql: 'e.count', notNull: true },
}

const refuses = (when: (s: Fields<S>) => Cond) => refusing(rule<S>({ on: 'o', when, refuse: { reason: '', fix: '' } }), columns)

test('a rule compiles to its negation, pushed down as a guard writes it', () => {
  assert.equal(refuses((s) => s.status.eq('draft')), "e.status <> 'draft'")
  assert.equal(refuses((s) => s.decider.eq('o\'neil')), "e.decider IS DISTINCT FROM 'o''neil'")
  assert.equal(refuses((s) => s.decider.ne(s.status)), 'e.decider IS NOT DISTINCT FROM e.status')
  assert.equal(refuses((s) => s.amount.le(3)), 'x.amount > 3')
  assert.equal(refuses((s) => s.decider.exists()), 'e.decider IS NULL')
  assert.equal(refuses((s) => s.decider.exists().not()), 'e.decider IS NOT NULL')
  assert.equal(refuses((s) => s.status.in(['a', 'b'])), "e.status NOT IN ('a', 'b')")
  assert.equal(
    refuses((s) => s.status.eq('a').and(s.amount.eq(1)).and(s.decider.eq(null))),
    "e.status <> 'a' OR x.amount IS DISTINCT FROM 1 OR e.decider IS DISTINCT FROM NULL",
  )
  assert.equal(refuses((s) => s.status.eq('a').or(s.amount.eq(1).and(s.decider.exists()))), "e.status <> 'a' AND (x.amount IS DISTINCT FROM 1 OR e.decider IS NULL)")
})

test('size, count and sum compile to what SQL folds', () => {
  assert.equal(refuses((s) => s.label.size().gt(0)), 'char_length(e.label) <= 0')
  assert.equal(refuses((s) => s.lines.count().ge(1)), '(SELECT count(*) FROM expense.line l WHERE l.expense = e.id) < 1')
  assert.equal(refuses((s) => s.lines.sum('amount').eq(s.amount)), '(SELECT coalesce(sum(l.amount), 0) FROM expense.line l WHERE l.expense = e.id) IS DISTINCT FROM x.amount')
})

test('a condition compiles as it is, and a field no column maps is refused', () => {
  const r = rule<S>({ on: 'o', when: (s) => s.status.eq('a').or(s.status.eq('b')).and(s.decider.exists()), refuse: { reason: '', fix: '' } })
  assert.equal(compiled(r.when, columns), "(e.status = 'a' OR e.status = 'b') AND e.decider IS NOT NULL")
  assert.throws(() => refusing(r, { ...columns, decider: undefined } as unknown as Columns<S>), /no column for the rule's field decider/)
  // A tree written by hand with a list of none compiles to no `IN ()`.
  const none = { on: ['o'], when: { kind: 'in', item: { kind: 'field', name: 'status' }, list: [] }, refuse: { reason: '', fix: '' } } as const
  assert.throws(() => refusing({ ...none, on: [...none.on], when: { ...none.when, list: [] } }, columns), /a list of one value at least/)
})

test('an order compiles over two numbers or two dates alone, never a column that names neither', () => {
  assert.equal(refuses((s) => s.spent.le(s.today)), 'e.day > cella.verdict_date()')
  assert.equal(refuses((s) => s.spent.ge(day('2026-01-01'))), "e.day < '2026-01-01'")
  // A column that names no type orders as SQL's collation might.
  assert.throws(() => refuses((s) => s.count.lt(3)), /orders numbers or dates alone/)
  // Nor does a number order against a date.
  assert.throws(() => refuses((s) => s.spent.le(s.amount as never)), /orders numbers or dates alone/)
  // A size measures a string's column alone, never a date's or a number's.
  assert.throws(() => refuses((s) => (s.spent as never as typeof s.label).size().eq(10)), /size of a string alone/)
  // Equality needs no type.
  assert.equal(refuses((s) => s.count.eq(3)), 'e.count <> 3')
})
