// The lifecycle generator: a record's statuses and moves, declared once,
// give the rules each move implies, before the write and as it leaves the
// record, and the evolve step that sets the status.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { day, decide, lifecycle, type Day } from '../src/index.ts'

const task = lifecycle({
  column: 'task.status',
  states: [
    { value: 'open', category: 'unstarted' },
    { value: 'held', category: 'backlog' },
    { value: 'done', category: 'completed' },
  ],
  moves: {
    'task:task:hold': { from: ['open'], to: 'held' },
    'task:task:finish': { from: ['open', 'held'], to: 'done', stamp: 'finished' },
  },
})

interface Left {
  status: string | null
  finished: Day | null
  today: Day
}

const today = day('2026-12-04')

test('before a write, the record is in a status the command moves from', () => {
  assert.equal(decide(task.before, 'task:task:finish', { status: 'held' }), null)
  assert.equal(decide(task.before, 'task:task:hold', { status: 'open' }), null)
  const refused = decide(task.before, 'task:task:hold', { status: 'done' })
  assert.deepEqual(refused?.refuse, { reason: 'the task is not open', fix: 'Hold an open task.' })
  assert.equal(decide(task.before, 'task:task:finish', { status: 'done' })?.refuse.fix, 'Finish an open or held task.')
})

test('as the write leaves it, the record is in the status the command moves to, its stamp the day', () => {
  const finish = task.after<Left>('task:task:finish')
  assert.deepEqual(finish.on, ['task:task:finish'])
  assert.equal(decide([finish], 'task:task:finish', { status: 'done', finished: today, today }), null)
  assert.equal(decide([finish], 'task:task:finish', { status: 'done', finished: day('2026-12-03'), today })?.refuse.reason, 'the write did not finish the task on its day')
  assert.equal(decide([finish], 'task:task:finish', { status: 'held', finished: today, today }), finish)
  const hold = task.after<Left>('task:task:hold')
  assert.equal(hold.refuse.reason, 'the write did not hold the task')
  assert.deepEqual(hold.when, { kind: 'compare', op: '==', left: { kind: 'field', name: 'status' }, right: { kind: 'value', value: 'held' } })
})

test('the evolve step sets the status and its stamp, and refuses a move from a status not its', () => {
  const t = { id: 't-1', status: 'held', finished: null as string | null }
  assert.deepEqual(task.step(t, 'task:task:finish', '2026-12-04'), { id: 't-1', status: 'done', finished: '2026-12-04' })
  assert.deepEqual(task.step({ ...t, status: 'open' }, 'task:task:hold', '2026-12-04'), { ...t, status: 'held' })
  assert.throws(() => task.step(t, 'task:task:hold', '2026-12-04'), /the task is held, not open/)
  assert.throws(() => task.step(t, 'task:task:reopen', '2026-12-04'), /no move of task.status/)
})

test('which moves lead where', () => {
  assert.ok(task.allows('held', 'done'))
  assert.ok(!task.allows('done', 'open'))
  assert.ok(!task.allows('held', 'held'))
})

test('a lifecycle refuses a status it does not declare, one declared twice, a move from none and a column not <table>.<column>', () => {
  const states = [{ value: 'a', category: 'unstarted' }, { value: 'b', category: 'completed' }] as const
  assert.throws(() => lifecycle({ column: 'x.status', states, moves: { 'x:x:go': { from: ['a'], to: 'c' as 'b' } } }), /does not declare/)
  assert.throws(() => lifecycle({ column: 'x.status', states: [...states, states[0]], moves: {} }), /twice/)
  assert.throws(() => lifecycle({ column: 'x.status', states, moves: { 'x:x:make': { from: [], to: 'a' } } }), /no move/)
  assert.throws(() => lifecycle({ column: 'status', states, moves: {} }), /<table>.<column>/)
})
