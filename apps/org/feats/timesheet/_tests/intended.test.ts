// What an entry's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the entry's month shown by it,
// the same `evolve` replay equality holds equal to the folds, and reads
// its standing again; a log, a correction or a body's save it predicts
// none of, nor what evolve refuses from the month shown; the page's own
// hours and entries stay its own. Run by `cella test slice timesheet`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Detail } from '../shared/models/index.ts'

const open: Detail = {
  id: 't-0042',
  circle: 'web',
  member: 'ines@intended.example',
  day: '2041-01-20',
  month: '2041-01',
  hours: 7,
  billable: true,
  note: 'Checkout',
  state: 'open',
  sheet: {
    circle: 'web',
    member: 'ines@intended.example',
    month: '2041-01',
    hours: 140,
    billable: 42,
    entries: 20,
    submitted: null,
    approved: null,
    approver: null,
    state: 'open',
  },
}
const ines = { actor: 'ines@intended.example', day: '2041-01-31' }
const hugo = { actor: 'hugo@intended.example', day: '2041-02-03' }

test('submitting and approving move the month shown as their events evolve it, its hours untouched', () => {
  const submitted = intended('submit', open, ines)
  assert.deepEqual(submitted, { ...open, state: 'submitted', sheet: { ...open.sheet, submitted: ines.day, state: 'submitted' } })
  const approved = intended('approve', submitted as Detail, hugo)
  assert.deepEqual(approved, { ...submitted, state: 'approved', sheet: { ...(submitted as Detail).sheet, approved: hugo.day, approver: hugo.actor, state: 'approved' } })
  assert.equal(approved?.sheet.hours, open.sheet.hours)
  assert.equal(approved?.hours, open.hours)
})

test('a month submitted again keeps its first day', () => {
  const submitted = intended('submit', open, ines) as Detail
  assert.equal(intended('submit', submitted, { actor: ines.actor, day: '2041-02-02' })?.sheet.submitted, ines.day)
})

test('a log, a correction and a body save are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  assert.equal(intended('log', open, ines), null)
  assert.equal(intended('correct', open, ines), null)
  assert.equal(intended('save', open, ines), null)
  // Inès approving her own month, which the approve guard refuses on the
  // server; the browser predicts all the same and the answer returns it.
  const submitted = intended('submit', open, ines) as Detail
  assert.equal(intended('approve', submitted, ines)?.state, 'approved')
})

test('what evolve refuses from the month shown is predicted by none, its refusal the answer\'s', () => {
  assert.equal(intended('approve', open, hugo), null)
  const approved = intended('approve', intended('submit', open, ines) as Detail, hugo) as Detail
  assert.equal(intended('approve', approved, hugo), null)
  assert.equal(intended('submit', approved, ines), null)
})
