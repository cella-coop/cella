// What this graft's block on a member's page shows at once as its form's
// write leaves it (architecture/code.md, "Immediate intent"): `intended` makes
// the event Spread from my pay's command would log and evolves the plan
// shown by it, the same `evolve` replay equality holds equal to the
// folds: that many instalments since the day, its instalment left to the
// server; the read itself is untouched, for a refused write to return to;
// a count that is no whole number above nought, nothing owed and any
// other write it predicts none of. Run by `cella test slice
// account-membership-payslip-transaction`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Plan } from '../shared/models/index.ts'

const fresh: Plan = { instalments: null, each: null, since: null, unpaid: 900_00, allowed: 12, own: true, withheld: [] }
const spread: Plan = {
  instalments: 6,
  each: 150_00,
  since: '2041-01-01',
  unpaid: 600_00,
  allowed: 10,
  own: true,
  withheld: [
    { id: 'inès~2041-01', month: '2041-01', amount: 150_00, entry: 'TX-2041-0031' },
    { id: 'inès~2041-02', month: '2041-02', amount: 150_00, entry: 'TX-2041-0058' },
  ],
}
const ines = { actor: 'ines@intended.example', day: '2041-03-04' }

test('spreading shows a plan of that many instalments since the day, its instalment unknown until it settles', () => {
  assert.deepEqual(intended('spread', fresh, { ...ines, fields: { instalments: '9' } }), { ...fresh, instalments: 9, since: ines.day, each: null })
})

test('spreading again replaces the plan, what pay withheld kept as read', () => {
  const read = structuredClone(spread)
  const again = intended('spread', spread, { ...ines, fields: { instalments: '4' } })
  assert.deepEqual(again, { ...spread, instalments: 4, since: ines.day, each: null })
  assert.equal(again?.withheld, spread.withheld)
  // The read is as it was, for a refusal, as beyond what the statutes
  // allow, to return to; whether it is within them is the guard's.
  assert.deepEqual(spread, read)
  assert.equal(intended('spread', spread, { ...ines, fields: { instalments: '40' } })?.instalments, 40)
})

test('a count that is no whole number above nought, nothing owed and any other write predict none', () => {
  for (const instalments of ['', '0', '-2', '2.5', 'six']) {
    assert.equal(intended('spread', fresh, { ...ines, fields: { instalments } }), null, instalments)
  }
  assert.equal(intended('spread', { ...fresh, unpaid: 0 }, { ...ines, fields: { instalments: '3' } }), null)
  for (const action of ['repay', 'pay', 'draw', 'profile']) {
    assert.equal(intended(action, fresh, { ...ines, fields: { instalments: '3' } }), null, action)
  }
})
