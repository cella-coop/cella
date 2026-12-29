// What a motion's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): none of its writes. A close is a
// verdict, what it decides the notary's to count, so its page draws it
// pending until the entry settles; a stance, a message and a proposal it
// predicts none of either. Run by `cella test slice motion`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Detail } from '../shared/models/index.ts'
import { actions } from '../shared/models/commands.ts'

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
  template: null,
  body: 'In green.',
  cutoff: null,
  terms: { id: 'majority', label: 'Majority', method: 'majority', share: null, quorum: [0, 1], ballot: 'open', consult: null, ranked: 'ranked-pairs' },
  given: [{ id: '12', receipt: 12, member: 'ana@intended.example', stance: 'for', at: '2041-02-05' }],
  options: [],
  actions: [],
  messages: [],
  leaves: [],
  seated: true,
  ranks: null,
  tally: { passes: true, counted: 4, given: 1, quorate: true },
  count: null,
  close: null,
  effects: [],
}
const camille = { actor: 'camille@intended.example', day: '2041-02-24' }

test('a close is a verdict, predicted by none: the motion shows closed once the notary answers', () => {
  assert.equal(actions['motion:motion:close'].verdict, true)
  assert.equal(intended('close', open, camille), null)
  assert.equal(intended('close', { ...open, closed: '2041-02-21', cutoff: 30, close: 40 }, camille), null)
})

test('a stance, a message and a proposal are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['vote', 'post', 'propose', 'put']) {
    assert.equal(intended(action, open, camille), null, action)
  }
})
