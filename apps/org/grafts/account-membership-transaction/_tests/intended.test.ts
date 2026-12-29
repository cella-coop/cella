// What this graft's blocks on a member's page show at once as a form's
// write leaves them (architecture/code.md, "Immediate intent"): `intended`
// makes the event Pay repayment's command would log and evolves the
// repayments shown by it, the same `evolve` replay equality holds equal
// to the folds: the next repaid on the day, what is repaid and left moved
// by its amount, its entry left to the server; the read itself is
// untouched, for a refused write to return to; a capital repaid in full,
// a payment in and a draw it predicts none of. Run by `cella test slice
// account-membership-transaction`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Shown } from '../shared/models/index.ts'

const left: Shown = {
  account: '4561-nadia',
  frozen: true,
  allowance: null,
  drawn: 0,
  balance: 0,
  subscribed: 'TX-2040-0012',
  own: false,
  draws: [],
  called: {
    subscribed: 900_00,
    paid: 900_00,
    unpaid: 0,
    cancelled: 0,
    owed: 900_00,
    repaid: 300_00,
    left: 600_00,
    next: 2,
    payments: [],
    repayments: [
      { id: 'nadia~1', n: 1, due: '2041-01-31', amount: 300_00, entry: 'TX-2041-0040', paid: '2041-01-31' },
      { id: 'nadia~2', n: 2, due: '2041-02-28', amount: 300_00, entry: null, paid: null },
      { id: 'nadia~3', n: 3, due: '2041-03-31', amount: 300_00, entry: null, paid: null },
    ],
  },
}
const julien = { actor: 'julien@intended.example', day: '2041-02-28' }
const frozen = structuredClone(left)

test('paying the next repayment shows it repaid on the day, its entry left to the server', () => {
  const repaid = intended('repay', left, julien)
  assert.deepEqual(repaid?.called.repayments[1], { id: 'nadia~2', n: 2, due: '2041-02-28', amount: 300_00, entry: null, paid: julien.day })
  assert.deepEqual(repaid?.called.repayments[2], left.called.repayments[2])
  assert.equal(repaid?.called.repaid, 600_00)
  assert.equal(repaid?.called.left, 300_00)
  assert.equal(repaid?.called.next, 3)
  assert.equal(repaid?.draws, left.draws)
  // The read is as it was, for a refusal, as before its day, to return to.
  assert.deepEqual(left, frozen)
})

test('paying the last shows the capital repaid in full, and then none is predicted', () => {
  const once = intended('repay', left, julien)!
  const last = intended('repay', once, { ...julien, day: '2041-03-31' })!
  assert.equal(last.called.next, null)
  assert.equal(last.called.left, 0)
  assert.equal(last.called.repaid, 900_00)
  assert.equal(intended('repay', last, julien), null)
})

test('a payment in and a draw, keyed by the entry the server numbers, predict none', () => {
  for (const action of ['pay', 'draw', 'spread', 'profile']) {
    assert.equal(intended(action, left, julien), null, action)
  }
})
