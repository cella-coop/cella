// A policy's legal wording as a reader sees it: its text, and each value
// marked in it a part of its own in plain words. Run by `cella test slice
// ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { marked, parts } from '../src/models/wording.ts'

test('a wording reads as its text, each marked value a part of its own in plain words', () => {
  const shown = parts("The {role: print-buyer} role holds {power: approve-bill}, to approve suppliers' bills, up to {limit: 1 500 € | more is stricter} a write, from {from: 2026-11-01}")
  const amount = shown[5]
  assert.ok('name' in amount && amount.literal === '1 500 €' && /1\D500,00\D€/.test(amount.shown), 'an amount as money')
  assert.deepEqual(
    shown.map((p) => ('name' in p ? [p.type, p.shown] : p.text)),
    [
      'The ',
      ['role', 'Print buyer'],
      ' role holds ',
      ['power', 'Approve bill'],
      ", to approve suppliers' bills, up to ",
      ['amount', amount.shown],
      ' a write, from ',
      ['day', '1 Nov 2026'],
    ],
  )
  const typed = (literal: string) => parts(`up to {limit: ${literal}}`)[1]
  const shownOf = (literal: string) => { const p = typed(literal); return 'shown' in p ? p.shown : '' }
  assert.match(shownOf('5 000 ISK'), /5\D000\DISK/, 'an amount in its own currency, by its exponent')
  assert.match(shownOf('1,234 KWD'), /1,234\DKWD/)
  assert.equal(shownOf('1.234 EUR'), '1.234 EUR', 'more decimals than its currency has is shown as written')
  assert.deepEqual(parts('No value here.'), [{ text: 'No value here.' }])
  assert.equal(marked('The {rate: 20 %} rate'), true)
  assert.equal(marked('No value here.'), false)
})
