// What a record's menu offers of its collection's writes, alone, from the
// moves its board makes: an expense's next write by its verb, from the one
// status it leaves; a task's moves under Move to, in its board's order,
// the status it is in ticked, and its completion by its verb; a motion's
// close once, by its verb, though it lands in either of two states; and
// the circle a row is judged over. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { offers, owner } from '../src/models/offer.ts'
import type { Shift } from '../src/models/query.ts'

const expense: Shift[] = [
  { by: 'status', from: ['draft'], to: ['submitted'], action: 'submit' },
  { by: 'status', from: ['submitted'], to: ['approved'], action: 'approve' },
  { by: 'status', from: ['submitted'], to: ['refused'], action: 'refuse' },
  { by: 'status', from: ['approved'], to: ['reimbursed'], action: 'reimburse' },
]
const statuses = ['backlog', 'next', 'active', 'review', 'done']
const task: Shift[] = [
  { by: 'status', to: ['active', 'backlog', 'next', 'review'], action: 'move' },
  { by: 'status', to: ['done'], action: 'complete' },
]
const motion: Shift[] = [{ by: 'state', from: ['open'], to: ['passed', 'rejected'], action: 'close', decides: true }]

const at = (value: string) => () => value
const order = (lanes: string[]) => () => lanes

test('an expense is offered the writes that leave the status it is in, each by its verb', () => {
  assert.deepEqual(offers(expense, at('draft'), order([])), { verbs: [{ write: 'submit', to: 'submitted' }], moves: [] })
  assert.deepEqual(
    offers(expense, at('submitted'), order([])).verbs.map((v) => v.write),
    ['approve', 'refuse'],
    'a submitted claim is approved or refused, never submitted again nor reimbursed',
  )
  assert.deepEqual(offers(expense, at('reimbursed'), order([])), { verbs: [], moves: [] }, 'a reimbursed one, nothing')
})

test("a task's moves are its states in the board's order, the one it is in ticked, and its completion a verb", () => {
  const o = offers(task, at('next'), order(statuses))
  assert.deepEqual(o.verbs, [{ write: 'complete', to: 'done' }])
  assert.deepEqual(o.moves, [
    {
      by: 'status',
      steps: [
        { value: 'backlog', write: 'move', here: false },
        { value: 'next', write: 'move', here: true },
        { value: 'active', write: 'move', here: false },
        { value: 'review', write: 'move', here: false },
      ],
    },
  ])
  const done = offers(task, at('done'), order(statuses))
  assert.deepEqual(done.verbs, [], 'a done task is not completed again')
  assert.deepEqual(done.moves[0]?.steps.filter((s) => s.here), [], 'and moves back to any open state, none ticked')
})

test("a motion's close is one verb, whichever state it lands in, and only while it is open", () => {
  assert.deepEqual(offers(motion, at('open'), order(['open', 'passed', 'rejected'])), { verbs: [{ write: 'close', to: 'passed' }], moves: [] })
  assert.deepEqual(offers(motion, at('passed'), order([])), { verbs: [], moves: [] })
})

test('a row is judged over the circle it names, none for one naming no circle', () => {
  assert.equal(owner({ circle: 'brand' }), 'brand')
  assert.equal(owner({ circle: null }), '')
  assert.equal(owner({}), '')
  assert.equal(owner(null), '')
})
