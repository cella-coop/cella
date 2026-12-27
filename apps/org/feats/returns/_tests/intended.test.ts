// What a distribution's page shows at once as Approve and Distribute
// leave it (architecture/code.md, "Immediate intent"): `intended` makes the
// event the write's command would log and evolves the split shown by it,
// the same `evolve` replay equality holds equal to the folds: approved on
// the day, distributed on the day, its figures, shares and basis as read;
// a write evolve refuses from the split shown, a draft, a terms' adoption
// and a body's save it predicts none of. Run by `cella test slice
// returns`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, stage, type Detail } from '../shared/models/index.ts'

const drafted: Detail = {
  id: '2040',
  year: 2040,
  currency: 'EUR',
  surplus: 61_400_00,
  basis: 'salary',
  approved: null,
  distributed: null,
  work: 27_630_00,
  legal: 9_210_00,
  development: 24_111_78,
  interest: 448_22,
  shares: [
    { id: '2040:work', kind: 'work', percent: 45, amount: 27_630_00 },
    { id: '2040:legal', kind: 'legal', percent: 15, amount: 9_210_00 },
    { id: '2040:development', kind: 'development', percent: 39.27, amount: 24_111_78 },
    { id: '2040:interest', kind: 'interest', percent: 0.73, amount: 448_22 },
  ],
}
const camille = { actor: 'camille@intended.example', day: '2041-01-29' }

test('approving shows the split approved on the day, its figures, shares and basis as read', () => {
  const next = intended('approve', drafted, camille)
  assert.deepEqual(next, { ...drafted, approved: camille.day })
  assert.equal(stage(next!), 'approved')
})

test('distributing shows an approved split distributed on the day, and one approved while the approval flies distributed after it', () => {
  const approved: Detail = { ...drafted, approved: '2041-01-20' }
  const next = intended('distribute', approved, camille)
  assert.deepEqual(next, { ...approved, distributed: camille.day })
  assert.equal(stage(next!), 'distributed')
  const both = intended('distribute', intended('approve', drafted, camille)!, camille)
  assert.deepEqual(both, { ...drafted, approved: camille.day, distributed: camille.day })
})

test('a write evolve refuses from the split shown is predicted by none: its refusal is the answer\'s', () => {
  const distributed: Detail = { ...drafted, approved: '2041-01-20', distributed: '2041-01-20' }
  assert.equal(intended('approve', distributed, camille), null, 'an approval of a split distributed')
  assert.equal(intended('approve', { ...drafted, approved: '2041-01-20' }, camille), null, 'an approval of a split approved on another day')
  assert.equal(intended('distribute', drafted, camille), null, 'a distribution of a split not approved')
  assert.equal(intended('distribute', distributed, camille), null, 'a distribution of a split distributed already')
  assert.equal(intended('distribute', { ...drafted, approved: '2041-02-01' }, camille), null, 'a distribution dated before its approval')
})

test('a draft, a terms\' adoption, a body\'s save and a create are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['draft', 'adopt', 'body', 'create', 'employ']) {
    assert.equal(intended(action, drafted, camille), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('approve', drafted, { actor: 'nobody@intended.example', day: camille.day })?.approved, camille.day)
})
