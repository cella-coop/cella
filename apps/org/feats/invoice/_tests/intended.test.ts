// What an invoice's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the invoice shown by it, the same
// `evolve` replay equality holds equal to the folds: a send dates it sent,
// a void, invoice-transaction's form, voided with the reason it sends; an
// issue, a payment and a body's save it predicts none of; the page's own
// lines, payments, standing and what it bills stay its own. Run by `cella
// test slice invoice`.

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
  lines: [{ id: 'l-1', n: 1, description: 'Print preparation', quantity: '1', unit_price: 1000_00, amount: 1000_00, vat_rate: '20', stacked: [] }],
  levied: [{ levy: 'vat', name: 'VAT', tax: 200_00 }],
  payments: [{ id: 'p-1', receipt: 1, at: '2041-01-25', amount: 200_00, method: 'transfer', reference: 'VIR-1' }],
  rated: null,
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

test('voiding it dates the invoice shown voided on the day, with the reason its form sends', () => {
  const voided = intended('void', issued, { ...julien, fields: { reason: ' Issued twice ' } })
  assert.deepEqual(voided, { ...issued, voided: julien.day, reason: 'Issued twice' })
  assert.equal(voided?.payments, issued.payments)
  // Its standing is `invoice.standing`'s, which the write's answer brings.
  assert.equal(voided?.state, issued.state)
})

test('an invoice voided already, and a void with no reason, predict none: the refusal is the answer\'s', () => {
  const once = { ...issued, voided: '2041-01-30', reason: 'Issued twice', state: 'voided' as const, overdue: false }
  assert.equal(intended('void', once, { ...julien, fields: { reason: 'Again' } }), null)
  assert.equal(intended('void', issued, { ...julien, fields: { reason: '  ' } }), null)
  assert.equal(intended('void', issued, julien), null)
})

test('an issue, a payment and a body save are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['issue', 'payment', 'save']) {
    assert.equal(intended(action, issued, julien), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('send', issued, { actor: 'nobody@intended.example', day: julien.day })?.sent, julien.day)
})
