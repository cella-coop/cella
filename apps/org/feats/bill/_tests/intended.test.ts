// What a bill's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the bill shown by it, the same
// `evolve` replay equality holds equal to the folds, and reads its
// standing again; a record or a body's save it predicts none of, nor a
// move its lifecycle does not make from the status shown; the page's own
// lines stay its own. Run by `cella test slice bill`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Detail } from '../shared/models/index.ts'

const recorded: Detail = {
  id: 'b-0042',
  supplier: 'Imprimerie du Parc',
  reference: 'F-2041-117',
  issued: '2041-01-20',
  due: '2041-02-20',
  label: 'Flyers',
  category: '606',
  currency: 'EUR',
  net: 400_00,
  vat: 80_00,
  total: 480_00,
  status: 'recorded',
  standing: 'recorded',
  recorded: '2041-01-21',
  recorder: 'sofia@intended.example',
  approved: null,
  approver: null,
  paid: null,
  lines: [{ id: 'l-1', n: 1, description: 'Flyers', quantity: '1', unit_price: 400_00, amount: 400_00, vat_rate: '20', stacked: [] }],
  taxed: [],
}
const hugo = { actor: 'hugo@intended.example', day: '2041-02-01' }
const julien = { actor: 'julien@intended.example', day: '2041-02-03' }

test('approving and paying move the bill shown as its events evolve it, its lines untouched', () => {
  const approved = intended('approve', recorded, hugo)
  assert.deepEqual(approved, { ...recorded, status: 'approved', standing: 'approved', approved: hugo.day, approver: hugo.actor })
  const paid = intended('pay', approved as Detail, julien)
  assert.deepEqual(paid, { ...approved, status: 'paid', standing: 'paid', paid: julien.day })
  assert.equal(paid?.lines, recorded.lines)
})

test('a bill read overdue stays overdue once approved, and is paid once paid, whatever the browser\'s day', () => {
  // The standing read is the coop's, by its verdict date; the browser's
  // day, a timezone away, changes none.
  for (const day of ['2041-01-25', '2041-03-01']) {
    const approved = intended('approve', { ...recorded, standing: 'overdue' }, { actor: hugo.actor, day }) as Detail
    assert.equal(approved.standing, 'overdue')
    assert.equal(intended('pay', approved, { actor: julien.actor, day })?.standing, 'paid')
  }
  // Read not overdue, past its due day by the browser's, it stays so.
  assert.equal(intended('approve', recorded, { actor: hugo.actor, day: '2041-03-01' })?.standing, 'approved')
})

test('a predicted bill keeps its own currency, not the base', () => {
  const krona: Detail = { ...recorded, currency: 'ISK', net: 40_000, vat: 8_000, total: 48_000 }
  assert.equal(intended('approve', krona, hugo)?.currency, 'ISK')
})

test('a record and a body save are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  assert.equal(intended('record', recorded, hugo), null)
  assert.equal(intended('save', recorded, hugo), null)
  // Sofia recorded it, which the approve guard refuses on the server; the
  // browser predicts all the same and the answer returns it.
  assert.equal(intended('approve', recorded, { actor: recorded.recorder, day: hugo.day })?.status, 'approved')
})

test('a move its lifecycle does not make from the status shown is predicted by none, its refusal the answer\'s', () => {
  assert.equal(intended('pay', recorded, julien), null)
  assert.equal(intended('approve', { ...recorded, status: 'approved', standing: 'approved' }, hugo), null)
})
