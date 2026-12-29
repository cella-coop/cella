// What a task's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the task shown by it, the same
// `evolve` replay equality holds equal to the folds; a move, a change, a
// body's save and a comment it predicts none of; the page's own title,
// body and threads stay its own. Run by `cella test slice task`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Page } from '../shared/models/index.ts'

const active: Page = {
  id: 't-12',
  title: 'Proof the spring catalogue',
  status: 'active',
  priority: 'high',
  due: '2041-03-01',
  created: '2041-02-02',
  completed: null,
  snapshot: null,
  canon: null,
  erased: false,
  comments: [],
  discuss: true,
  reactions: true,
}
const thomas = { actor: 'thomas@intended.example', day: '2041-02-24' }

test('completing it shows the task done on the day, all else as read', () => {
  const done = intended('complete', active, thomas)
  assert.deepEqual(done, { ...active, status: 'done', completed: thomas.day })
  assert.equal(done?.title, active.title)
  assert.equal(done?.comments, active.comments)
})

test('a task done already keeps its first day, as evolve keeps it', () => {
  const once = { ...active, status: 'done' as const, completed: '2041-02-20' }
  assert.deepEqual(intended('complete', once, thomas), once)
})

test('a move, a change, a body save and a comment are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['create', 'move', 'set', 'save', 'post', 'resolve', 'react']) {
    assert.equal(intended(action, active, thomas), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('complete', active, { actor: 'nobody@intended.example', day: thomas.day })?.completed, thomas.day)
})
