// GOBL's decimals as cella reads and writes them: an amount in a
// currency's own decimals and back, refused past them and never rounded;
// a percentage and a quantity by their digits alone; a line's amount and
// VAT rounded as the notary rounds them; and an address's lines to GOBL's
// parts and back, the same lines. Run by `cella test slice gobl`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { address, amount, lines, minor, percent, plain, rate, tax, times } from '../src/index.ts'

test('an amount is written in its currency\'s decimals and read back, never rounded', () => {
  assert.equal(amount(1440000, 'EUR'), '14400.00')
  assert.equal(amount(5, 'EUR'), '0.05')
  assert.equal(amount(-1250, 'EUR'), '-12.50')
  assert.equal(amount(5000, 'ISK'), '5000')
  assert.equal(amount(1, 'KWD'), '0.001')
  assert.equal(minor('14400.00', 'EUR'), 1440000)
  assert.equal(minor('14400', 'EUR'), 1440000)
  assert.equal(minor('12.500', 'EUR'), 1250)
  assert.equal(minor('-12.5', 'EUR'), -1250)
  assert.equal(minor('5000', 'ISK'), 5000)
  assert.throws(() => minor('12.505', 'EUR'), /more decimals than EUR's 2/)
  assert.throws(() => minor('5000.5', 'ISK'), /more decimals than ISK's 0/)
  assert.throws(() => minor('1e3', 'EUR'), /not an amount/)
  assert.throws(() => minor('1', 'XYZ'), /no currency ISO 4217 names/)
})

test('a percentage and a quantity are written by their digits alone', () => {
  assert.equal(plain('2.50'), '2.5')
  assert.equal(plain('1.000'), '1')
  assert.equal(plain('007'), '7')
  assert.equal(percent('20.00'), '20%')
  assert.equal(percent('5.50'), '5.5%')
  assert.equal(rate('20.0%'), '20')
  assert.equal(rate('5.5%'), '5.5')
  assert.throws(() => rate('20'), /not a percentage/)
})

test('a line\'s amount and VAT round as the notary\'s do, and say when they needed to', () => {
  assert.deepEqual(times(1250, '2.5', 'half-away-from-zero'), { amount: 3125, exact: true })
  assert.deepEqual(times(333, '1.5', 'half-away-from-zero'), { amount: 500, exact: false })
  assert.deepEqual(times(333, '1.5', 'half-even'), { amount: 500, exact: false })
  assert.deepEqual(times(1, '0.5', 'half-even'), { amount: 0, exact: false })
  assert.equal(tax(1200000, '20', 'half-away-from-zero'), 240000)
  assert.equal(tax(1010, '5.5', 'half-away-from-zero'), 56)
  assert.equal(tax(1010, '5.5', 'toward-zero'), 55)
})

test('an address\'s lines map to GOBL\'s parts and back to the same lines', () => {
  const shop = '8 place du Marché\n93100 Montreuil'
  assert.deepEqual(address(shop, 'FR'), { street: '8 place du Marché', code: '93100', locality: 'Montreuil', country: 'FR' })
  const town = 'Hôtel de ville\n1 place de la République\n91400 Clairval'
  assert.deepEqual(address(town, 'FR'), { street: 'Hôtel de ville', street_extra: '1 place de la République', code: '91400', locality: 'Clairval', country: 'FR' })
  const oslo = 'Karl Johans gate 1\n0154 Oslo'
  const bare = 'Somewhere without a code'
  for (const text of [shop, town, oslo, bare]) {
    assert.equal(lines(address(text, 'NO')), text)
  }
})
