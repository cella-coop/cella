// What a payslip's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the payslip's run by it, the same
// `evolve` replay equality holds equal to the folds; a body's save it
// predicts none of, nor a write evolve refuses from the run shown; the
// payslip's figures, hours and member stay its own. Run by `cella test
// slice payslip`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Payslip } from '../shared/models/index.ts'

const prepared: Payslip = {
  id: '2041-01~ines@intended.example',
  month: '2041-01',
  member: 'ines@intended.example',
  hours: 151.5,
  currency: 'EUR',
  gross: 2800_00,
  employee: 616_00,
  employer: 1176_00,
  net: 2184_00,
  cost: 3976_00,
  state: 'prepared',
  generated: '2041-01-28',
  approved: null,
  approver: null,
  paid: null,
}
const julien = { actor: 'julien@intended.example', day: '2041-01-30' }

test('approving the run dates it approved on the day by its approver, its figures as read', () => {
  assert.deepEqual(intended('approve', prepared, julien), { ...prepared, state: 'approved', approved: julien.day, approver: julien.actor })
})

test('paying an approved run dates it paid on the day, its approval kept', () => {
  const approved: Payslip = { ...prepared, state: 'approved', approved: '2041-01-29', approver: 'ines@intended.example' }
  assert.deepEqual(intended('pay', approved, julien), { ...approved, state: 'paid', paid: julien.day })
})

test('a predicted payslip keeps its own currency, not the base', () => {
  const krona: Payslip = { ...prepared, currency: 'ISK', gross: 600_000, net: 480_000 }
  assert.equal(intended('approve', krona, julien)?.currency, 'ISK')
})

test('a write evolve refuses from the run shown is predicted by none: its refusal is the answer\'s', () => {
  assert.equal(intended('pay', prepared, julien), null)
  const approved: Payslip = { ...prepared, state: 'approved', approved: '2041-01-29', approver: 'ines@intended.example' }
  assert.equal(intended('approve', approved, julien), null)
  const paid: Payslip = { ...approved, state: 'paid', paid: '2041-01-30' }
  assert.equal(intended('pay', paid, julien), null)
})

test('a generation and a body save are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['generate', 'save']) {
    assert.equal(intended(action, prepared, julien), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('approve', prepared, { actor: 'nobody@intended.example', day: julien.day })?.approver, 'nobody@intended.example')
})
