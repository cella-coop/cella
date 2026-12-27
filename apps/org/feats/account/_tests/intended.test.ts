// What a period's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the period shown by it, the same
// `evolve` replay equality holds equal to the folds; a close dates it
// closed on the day, its month as read; an opening, a body's save, an
// adoption and a freeze it predicts none of. Run by `cella test slice
// account`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Period } from '../shared/models/index.ts'

const open: Period = { id: '2041-01', month: '2041-01', closed: null }
const julien = { actor: 'julien@intended.example', day: '2041-02-05' }

test('closing the month dates the period shown closed on the day, its month as read', () => {
  const closed = intended('close', open, julien)
  assert.deepEqual(closed, { ...open, closed: julien.day })
})

test('a period closed already is predicted none, as evolve refuses a second close', () => {
  assert.equal(intended('close', { ...open, closed: '2041-02-02' }, julien), null)
})

test('an opening, a body save, an adoption and a freeze are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['open', 'save-period', 'adopt', 'freeze']) {
    assert.equal(intended(action, open, julien), null, action)
  }
  // Before the month ends, or by whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('close', { ...open, month: '2041-02', id: '2041-02' }, { actor: 'nobody@intended.example', day: julien.day })?.closed, julien.day)
})
