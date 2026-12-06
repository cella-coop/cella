// What an invoice's page shows at once as a form's write leaves it
// (architecture.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the invoice shown by it, the same
// `evolve` replay equality holds equal to the folds; an issue, a payment,
// a void and a body's save it predicts none of; the page's own lines,
// payments, standing and what it bills stay its own. Run by `cella test
// slice invoice`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Detail } from '../shared/models/index.ts'

const issued: Detail = {
  id: 'F-2041-0007',
  series: 'F-2041',
  number: 7,
  issued: '2041-01-20',
  due: '2041-02-19',
  bill_to: 'Maison Ferrand',
  bill_address: '16 avenue Jean-Jaurès\n93500 Pantin',
  label: 'Packaging, print preparation',
  currency: 'EUR',
  net: 1000_00,
  vat: 200_00,
  total: 1200_00,
  paid: 200_00,
  owed: 1000_00,
  credit: 0,
  state: 'partial',
  overdue: true,
  sent: null,
  voided: null,
  reason: null,
  lines: [{ id: 'l-1', n: 1, description: 'Print preparation', quantity: '1', unit_price: 1000_00, amount: 1000_00, vat_rate: '20' }],
  payments: [{ id: 'p-1', receipt: 1, at: '2041-01-25', amount: 200_00, method: 'transfer', reference: 'VIR-1' }],
}
const julien = { actor: 'julien@intended.example', day: '2041-02-24' }

test('marking it sent dates the invoice shown sent on the day, all else as read', () => {
  const sent = intended('send', issued, julien)
  assert.deepEqual(sent, { ...issued, sent: julien.day })
  assert.equal(sent?.lines, issued.lines)
  assert.equal(sent?.payments, issued.payments)
})

test('an invoice already sent keeps its first day, and a voided one stays unsent, as evolve keeps them', () => {
  const once = { ...issued, sent: '2041-01-21' }
  assert.deepEqual(intended('send', once, julien), once)
  const voided = { ...issued, voided: '2041-01-30', reason: 'Issued twice', state: 'voided' as const, overdue: false }
  assert.deepEqual(intended('send', voided, julien), voided)
})

test('a predicted invoice keeps its own currency, not the base', () => {
  const krona: Detail = { ...issued, currency: 'ISK', net: 100_000, vat: 20_000, total: 120_000 }
  assert.equal(intended('send', krona, julien)?.currency, 'ISK')
})

test('an issue, a payment, a void and a body save are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['issue', 'payment', 'void', 'save']) {
    assert.equal(intended(action, issued, julien), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('send', issued, { actor: 'nobody@intended.example', day: julien.day })?.sent, julien.day)
})
