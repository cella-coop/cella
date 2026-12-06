// What a motion's page shows at once as a form's write leaves it
// (architecture.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the motion shown by it, the same
// `evolve` replay equality holds equal to the folds; a close dates it
// closed on the day, its cutoff, the close's receipt, left as read, so
// what it decides is the server's to count; a stance and a message it
// predicts none of. Run by `cella test slice motion`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Detail } from '../shared/models/index.ts'

const open: Detail = {
  id: 'M-0007',
  circle: 'assembly',
  circleName: 'Assembly',
  author: 'assembly',
  authorName: 'Assembly',
  authorCircle: 'assembly',
  title: 'Paint the workshop',
  method: 'majority',
  procedure: 'majority',
  ballot: 'open',
  proposed: '2041-02-03',
  deadline: '2041-02-20',
  closed: null,
  body: 'In green.',
  cutoff: null,
  terms: { id: 'majority', label: 'Majority', method: 'majority', share: null, quorum: [0, 1], ballot: 'open', consult: null },
  given: [{ id: '12', receipt: 12, member: 'ana@intended.example', stance: 'for', at: '2041-02-05' }],
  actions: [],
  messages: [],
  leaves: [],
  seated: true,
  tally: { passes: true, counted: 4, given: 1, quorate: true },
  close: null,
  effects: [],
}
const camille = { actor: 'camille@intended.example', day: '2041-02-24' }

test('closing it dates the motion shown closed on the day, its cutoff, tally and stances as read', () => {
  const closed = intended('close', open, camille)
  assert.deepEqual(closed, { ...open, closed: camille.day })
  assert.equal(closed?.cutoff, null)
  assert.equal(closed?.tally, open.tally)
  assert.equal(closed?.given, open.given)
  assert.equal(closed?.effects, open.effects)
})

test('a motion closed already is predicted none, as evolve refuses its close', () => {
  const was = { ...open, closed: '2041-02-21', cutoff: 30, close: 40 }
  assert.equal(intended('close', was, camille), null)
})

test('a stance, a message and a proposal are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['vote', 'post', 'propose', 'put']) {
    assert.equal(intended(action, open, camille), null, action)
  }
  // Before its deadline, or by whoever presses it, the browser predicts; the server's guard decides.
  const early = { ...open, deadline: '2041-03-01' }
  assert.equal(intended('close', early, { actor: 'nobody@intended.example', day: camille.day })?.closed, camille.day)
})
