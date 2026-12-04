// What an expense's page shows at once as a form's write leaves
// (architecture.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the expense shown by it, the
// same `evolve` replay equality holds equal to the folds; a claim or a
// body's save it predicts none of, nor a move its lifecycle does not make
// from the status shown; the page's own fields stay its own.
// Run by `cella test slice expense`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Expense } from '../shared/models/expense.ts'

const draft: Expense = {
  id: 'ex-0042',
  member: 'sofia@intended.example',
  day: '2041-01-30',
  label: 'Train to Lyon',
  category: '6251',
  currency: 'EUR',
  net: 150_00,
  vat: 30_00,
  total: 180_00,
  receipt: 'ticket.pdf',
  status: 'draft',
  submitted: null,
  decided: null,
  decider: null,
  reimbursed: null,
}
const hugo = { actor: 'hugo@intended.example', day: '2041-02-01' }

test('each lifecycle write moves the expense shown as its event evolves it, its own fields untouched', () => {
  const submitted = intended('submit', draft, { actor: draft.member, day: '2041-01-31' })
  assert.deepEqual(submitted, { ...draft, status: 'submitted', submitted: '2041-01-31' })
  const approved = intended('approve', submitted as Expense, hugo)
  assert.deepEqual(approved, { ...submitted, status: 'approved', decided: hugo.day, decider: hugo.actor })
  assert.deepEqual(intended('refuse', submitted as Expense, hugo), { ...submitted, status: 'refused', decided: hugo.day, decider: hugo.actor })
  assert.deepEqual(intended('reimburse', approved as Expense, { actor: 'julien@intended.example', day: '2041-02-03' }), {
    ...approved,
    status: 'reimbursed',
    reimbursed: '2041-02-03',
  })
})

test('a predicted expense keeps its own currency, not the base', () => {
  const krona: Expense = { ...draft, currency: 'ISK', net: 15_000, vat: 3_000, total: 18_000 }
  assert.equal(intended('submit', krona, { actor: krona.member, day: '2041-01-31' })?.currency, 'ISK')
})

test('a claim and a body save are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  assert.equal(intended('capture', draft, hugo), null)
  assert.equal(intended('save', draft, hugo), null)
  // Hugo is not its member, which the submit guard refuses on the server;
  // the browser predicts all the same and the answer returns it.
  assert.equal(intended('submit', draft, hugo)?.status, 'submitted')
})

test('a move its lifecycle does not make from the status shown is predicted by none, its refusal the answer\'s', () => {
  assert.equal(intended('approve', draft, hugo), null)
  assert.equal(intended('reimburse', { ...draft, status: 'submitted', submitted: '2041-01-31' }, hugo), null)
  assert.equal(intended('submit', { ...draft, status: 'refused' }, hugo), null)
})
