// A board's drop, through the card's own intent (`MoveState`) and the
// page's writes (`WriteState`), a route standing for the server whose
// answers the test gives when it likes: the card is drawn at once in the
// column it entered, settles where the rows read again put it, and,
// refused, returns to the column it left with the guard's reason, the
// live region saying so and never that it was dropped before the server
// answered. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Answer } from '../src/post.ts'
import type { Route } from '../src/hooks/WriteState.svelte.ts'

// The runes as plain values: what is tested is where a card is drawn,
// not what draws it.
const state = Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v })
Object.assign(globalThis, { $state: state, $effect: () => {} })
const { MoveState } = await import('../src/hooks/MoveState.svelte.ts')
const { WriteState } = await import('../src/hooks/WriteState.svelte.ts')
const { DragState } = await import('../src/hooks/DragState.svelte.ts')

// A board's page whose sends each wait for the test to answer them; what
// each sent, and how often the page read again.
function board() {
  const posted: { write: string; fields: [string, string][]; id?: string; answer: (a: Answer) => void }[] = []
  let read = 0
  const route: Route = {
    form: () => {
      throw new Error('a drop posts no form')
    },
    send: (write, fields, id) => {
      const answered = new Promise<Answer>((answer) => posted.push({ write, fields, id, answer }))
      return Object.assign(answered, { updates: () => answered })
    },
    prove: () => {
      throw new Error('the test answers with the outcome')
    },
    touched: [],
    after: async () => {
      read++
    },
    again: async () => {
      read++
    },
    pin: () => route,
  }
  const writes = new WriteState()
  writes.serve(() => route)
  const drag = new DragState()
  const said: string[] = []
  drag.listen('board', () => said.push(drag.announcement))
  const moves = new MoveState(writes, drag)
  return { moves, writes, drag, posted, said, read: () => read }
}

const settled = () => new Promise((r) => setTimeout(r, 0))
const stood = (entry: number): Answer => ({ status: 200, done: { op: 'task:task:move', state: 'settled', entry, then: [] } })
const refused: Answer = { status: 422, done: { op: 'task:task:move', state: 'refused', reason: 'a task in review needs a reviewer', then: [] } }

test('a dropped card is drawn at once in the column it entered, and settles there once its write stands', async () => {
  const { moves, posted, said, read } = board()
  const moving = moves.move('t1', 'move', 'state', 'Todo', 'Doing', false, 'board')
  assert.equal(moves.column('t1', 'state', 'Todo'), 'Doing', 'drawn where it went before the server answers')
  assert.equal(moves.held('t1', 'state')?.writing, true, 'marked as moving')
  await settled()
  assert.deepEqual(posted.map((p) => [p.write, p.fields, p.id]), [['move', [['to', 'Doing']], 't1']])
  posted[0]!.answer(stood(3))
  await moving
  assert.equal(moves.held('t1', 'state')?.writing, false)
  assert.equal(moves.column('t1', 'state', 'Doing'), 'Doing', 'drawn where the rows read again put it')
  assert.equal(read(), 1, 'the rows were read again')
  assert.deepEqual(said, ['Moved to Doing.'])
})

test('a card whose move stood stays where it went until the rows read again, never drawn back in the column it left', async () => {
  const { moves, posted } = board()
  const moving = moves.move('t1', 'move', 'state', 'Todo', 'Doing', false, 'board')
  await settled()
  posted[0]!.answer(stood(3))
  await moving
  assert.equal(moves.column('t1', 'state', 'Todo'), 'Doing', 'the page still reads it in Todo, and it stays in Doing')
  assert.equal(moves.column('t1', 'state', 'Doing'), 'Doing', 'the rows read again put it in Doing')
  assert.equal(moves.column('t1', 'state', 'Todo'), 'Todo', 'moved back by another since, it is drawn as read')
})

test('a refused drop returns the card to the column it left and says why', async () => {
  const { moves, writes, posted, said } = board()
  const moving = moves.move('t1', 'move', 'state', 'Todo', 'Review', false, 'board')
  await settled()
  posted[0]!.answer(refused)
  await moving
  assert.equal(moves.column('t1', 'state', 'Todo'), 'Todo', 'back in the column it left')
  assert.equal(moves.held('t1', 'state')?.reason, 'a task in review needs a reviewer', 'its mark says why')
  assert.equal(writes.done?.state, 'refused')
  assert.deepEqual(said, ['Not moved to Review: a task in review needs a reviewer.'])
})

test('the keyboard drop says it is moving, never that it was dropped, until the write answers', () => {
  const { drag } = board()
  drag.lift('board', 't1', 'Todo', 'keyboard', 'Write the docs')
  drag.aim('Doing')
  drag.land()
  assert.equal(drag.announcement, 'Moving to Doing.')
})

test('a move whose write decides where the card lands is drawn moving in the column it left', async () => {
  const { moves, posted, said } = board()
  const moving = moves.move('m1', 'close', 'state', 'Open', 'Carried', true, 'board')
  assert.equal(moves.column('m1', 'state', 'Open'), 'Open', 'the browser cannot know where it lands')
  assert.equal(moves.held('m1', 'state')?.writing, true)
  await settled()
  posted[0]!.answer(stood(4))
  await moving
  assert.deepEqual(said, ['Moved.'])
})

test('a card posts one move at a time: a newer drop supersedes one still waiting, which is never sent', async () => {
  const { moves, posted, said } = board()
  const first = moves.move('t1', 'move', 'state', 'Todo', 'Doing', false, 'board')
  await settled()
  const second = moves.move('t1', 'move', 'state', 'Doing', 'Review', false, 'board')
  const third = moves.move('t1', 'move', 'state', 'Review', 'Done', false, 'board')
  assert.equal(moves.column('t1', 'state', 'Todo'), 'Done', 'drawn where the latest drop went')
  posted[0]!.answer(stood(5))
  await first
  await settled()
  assert.equal(posted.length, 2, 'the drop superseded while it waited was never sent')
  assert.deepEqual(posted[1]!.fields, [['to', 'Done']])
  posted[1]!.answer(stood(6))
  await Promise.all([second, third])
  assert.deepEqual(said, ['Moved to Done.'], 'only the latest move is said')
})

test("a move on one field leaves the card's other fields alone", async () => {
  const { moves, posted } = board()
  const moving = moves.move('t1', 'assign', 'owner', 'ana', 'ben')
  assert.equal(moves.column('t1', 'owner', 'ana'), 'ben')
  assert.equal(moves.column('t1', 'state', 'Todo'), 'Todo')
  await settled()
  posted[0]!.answer(stood(7))
  await moving
})
