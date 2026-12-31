// What an expense's page shows at once as a form's write leaves
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the expense shown by it, the
// same `evolve` replay equality holds equal to the folds; a claim or a
// body's save it predicts none of, nor a verdict, an approve, a refusal
// or a reimbursement, whose guard reads a budget or a limit the page
// cannot see, nor a move its lifecycle does not make from the status
// shown; the page's own fields stay its own.
// Run by `cella test slice expense`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Expense } from '../shared/models/expense.ts'
import { actions } from '../shared/models/commands.ts'

const draft: Expense = {
  id: 'ex-0042',
  member: 'sofia@intended.example',
  day: '2041-01-30',
  label: 'Train to Lyon',
  category: '6251',
  currency: 'EUR',
  net: 150_00,
  vat: 30_00,
  levies: null,
  total: 180_00,
  receipt: 'ticket.pdf',
  status: 'draft',
  submitted: null,
  decided: null,
  decider: null,
  reimbursed: null,
}
const hugo = { actor: 'hugo@intended.example', day: '2041-02-01' }
const submitted: Expense = { ...draft, status: 'submitted', submitted: '2041-01-31' }
const approved: Expense = { ...submitted, status: 'approved', decided: hugo.day, decider: hugo.actor }

test('a submit moves the expense shown as its event evolves it, its own fields untouched', () => {
  assert.deepEqual(intended('submit', draft, { actor: draft.member, day: '2041-01-31' }), submitted)
})

test('a verdict is predicted by none: an approve, a refusal and a reimbursement show once the notary answers', () => {
  assert.deepEqual(
    Object.entries(actions).filter(([, l]) => 'verdict' in l && l.verdict).map(([op]) => op),
    ['expense:expense:approve', 'expense:expense:refuse', 'expense:expense:reimburse'],
  )
  assert.equal(intended('approve', submitted, hugo), null)
  assert.equal(intended('refuse', submitted, hugo), null)
  assert.equal(intended('reimburse', approved, { actor: 'julien@intended.example', day: '2041-02-03' }), null)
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

test('an edit shows the fields its form sends, read as its command reads them, the draft still a draft', () => {
  const sofia = { actor: draft.member, day: '2041-02-01' }
  const fields = { label: 'Train to Lyon and back', day: '2041-01-29', category: '6256', net: '160,50', vat: '32.10', receipt: '' }
  assert.deepEqual(intended('update', draft, { ...sofia, fields }), {
    ...draft, label: 'Train to Lyon and back', day: '2041-01-29', category: '6256', net: 160_50, vat: 32_10, total: 192_60, receipt: null,
  })
  assert.equal(intended('update', draft, { ...sofia, fields: { ...fields, vat: '0' } })?.vat, null, 'a VAT of nothing is none, as its command reads it')
  assert.equal(intended('update', draft, { ...sofia, fields: { ...fields, net: 'lots' } }), null, 'an amount its command refuses is predicted by none')
  // Its page reads what its form offers with it, the categories its
  // jurisdiction charges an expense to.
  const offered = { today: sofia.day, categories: [{ code: '6251', label: 'Travel' }, { code: '6256', label: 'Missions' }], vat: 'VAT', levies: [] }
  assert.equal(intended('update', { ...draft, offered }, { ...sofia, fields: { ...fields, category: '999' } }), null, 'a category its page offers none of is predicted by none')
})

test('a move its lifecycle does not make from the status shown is predicted by none, its refusal the answer\'s', () => {
  assert.equal(intended('submit', { ...draft, status: 'refused' }, hugo), null)
  assert.equal(intended('submit', submitted, hugo), null)
})
