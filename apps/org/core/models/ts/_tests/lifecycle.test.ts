// The lifecycle generator: a record's statuses and moves, declared once,
// give the rules each move implies, before the write and as it leaves the
// record, and the evolve step that sets the status; and their types say
// what a state must hold to read a move's rule, and what the step makes
// of a record.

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

type Status = (typeof task.states)[number]['value']

interface Left {
  status: Status | null
  finished: Day | null
  today: Day
}

// Whether two types are one, as the compiler judges them.
type Same<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false
const same = <A, B>(_: Same<A, B>) => {}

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

test('a move\'s rule reads a state holding its status, and its stamp and today where it stamps one, as its types say', () => {
  // A state holding the status alone reads a move that stamps nothing.
  task.after<{ status: Status }>('task:task:hold')
  // @ts-expect-error nor one that stamps a field it does not hold
  task.after<{ status: Status; today: Day }>('task:task:finish')
  // @ts-expect-error nor one whose stamp is no day, as its today is
  task.after<{ status: Status; finished: number; today: Day }>('task:task:finish')
  // @ts-expect-error a state holding no status reads no move
  task.after<{}>('task:task:hold')
  // @ts-expect-error nor one holding a status it does not declare
  task.after<{ status: 'gone' }>('task:task:hold')
  // @ts-expect-error a command that is no move has no rule
  assert.throws(() => task.after<Left>('task:task:reopen'), /no move of task.status/)
})

test('the evolve step sets the status and its stamp, and refuses a move from a status not its', () => {
  const t = { id: 't-1', status: 'held' as Status, finished: null as string | null }
  assert.deepEqual(task.step(t, 'task:task:finish', '2026-12-04'), { id: 't-1', status: 'done', finished: '2026-12-04' })
  assert.deepEqual(task.step({ ...t, status: 'open' }, 'task:task:hold', '2026-12-04'), { ...t, status: 'held' })
  assert.throws(() => task.step(t, 'task:task:hold', '2026-12-04'), /the task is held, not open/)
  // @ts-expect-error a command that is no move is no step
  assert.throws(() => task.step(t, 'task:task:reopen', '2026-12-04'), /no move of task.status/)
})

test('what the step makes of a record is typed as it is: its status the move\'s, its stamp the day, the rest as it was', () => {
  const t = { id: 't-1', status: 'held' as Status, finished: null as Day | null, owner: 'sofia' }
  const done = task.step(t, 'task:task:finish', today)
  same<typeof done, { id: string; owner: string; status: 'done'; finished: Day }>(true)
  const held = task.step({ ...t, status: 'open' as Status }, 'task:task:hold', today)
  same<typeof held, { id: string; owner: string; finished: Day | null; status: 'held' }>(true)
  // @ts-expect-error a finished task is done, never held
  same<typeof done, typeof t>(true)
  // A step by one of two moves is either record, each as its move makes it.
  const op = 'task:task:hold' as 'task:task:hold' | 'task:task:finish'
  const either = task.step({ ...t, status: 'open' as Status }, op, today)
  same<typeof either, { id: string; owner: string; finished: Day | null; status: 'held' } | { id: string; owner: string; status: 'done'; finished: Day }>(true)
  // @ts-expect-error a held task keeps its finished as it was, never the day
  same<typeof either, { id: string; owner: string; status: 'held' | 'done'; finished: Day }>(true)
  // A step its types refuse is built, never run.
  // @ts-expect-error a record holds its status as one the lifecycle declares
  void (() => task.step({ ...t, status: 1 }, 'task:task:hold', today))
  // @ts-expect-error and the field the move stamps
  void (() => task.step({ id: 't-1', status: 'open' as Status }, 'task:task:finish', today))
  // @ts-expect-error a stamp is a day, never a number
  void (() => task.step({ ...t, finished: 3 }, 'task:task:finish', today))
})

test('which moves lead where', () => {
  assert.ok(task.allows('held', 'done'))
  assert.ok(!task.allows('done', 'open'))
  assert.ok(!task.allows('held', 'held'))
})

test('a lifecycle refuses a status it does not declare, one declared twice, none, no move, a move from none and a column not <table>.<column>', () => {
  const states = [{ value: 'a', category: 'unstarted' }, { value: 'b', category: 'completed' }] as const
  const go = { 'x:x:go': { from: ['a'], to: 'b' } } as const
  assert.throws(() => lifecycle({ column: 'x.status', states, moves: { 'x:x:go': { from: ['a'], to: 'c' as 'b' } } }), /does not declare/)
  assert.throws(() => lifecycle({ column: 'x.status', states: [...states, states[0]], moves: go }), /twice/)
  // @ts-expect-error a lifecycle declares a status at least
  assert.throws(() => lifecycle({ column: 'x.status', states: [], moves: {} }), /declares no status/)
  assert.throws(() => lifecycle({ column: 'x.status', states, moves: {} }), /declares no move/)
  assert.throws(() => lifecycle({ column: 'x.status', states, moves: { 'x:x:make': { from: [], to: 'a' } } }), /no move/)
  assert.throws(() => lifecycle({ column: 'status', states, moves: go }), /<table>.<column>/)
})

test('a status edited in place is declared, none by default, and one the lifecycle does not declare is refused', () => {
  assert.deepEqual(task.editable, [])
  const drafted = lifecycle({
    column: 'note.status',
    states: [{ value: 'draft', category: 'unstarted' }, { value: 'sent', category: 'completed' }],
    moves: { 'note:note:send': { from: ['draft'], to: 'sent' } },
    editable: ['draft'],
  })
  assert.deepEqual(drafted.editable, ['draft'])
  assert.ok(!drafted.allows('draft', 'draft'))
  assert.throws(
    () => lifecycle({ column: 'note.status', states: drafted.states, moves: drafted.moves, editable: ['gone' as 'draft'] }),
    /note.status edits gone in place, which it does not declare/,
  )
})
