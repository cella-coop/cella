// Typed money read by string into minor units, never through a float: by
// its currency's exponent, refused past it and never rounded, and the
// exponents the notary's `cella.currency` holds. Run by
// `cella test slice db`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { currencies, decimal, exponent, hundredths, minor, minutes, thousandths } from '../src/money.ts'

test('an amount is read into its currency\'s minor units by string', () => {
  assert.equal(minor('12,50'), 1250)
  assert.equal(minor('1 234.56', 'EUR'), 123456)
  assert.equal(minor('1 234,5'), 123450)
  assert.equal(minor('0.29'), 29)
  assert.equal(minor('1.15'), 115)
  assert.equal(minor('5000', 'ISK'), 5000)
  assert.equal(minor('1.234', 'KWD'), 1234)
  assert.equal(minor('-3,10', 'EUR', false), -310)
})

test('more decimals than the currency has are refused, never rounded', () => {
  assert.throws(() => minor('1.234'), /3 decimals, more than the 2/)
  assert.throws(() => minor('5000,5', 'ISK'), /1 decimals, more than the 0/)
  assert.throws(() => minor('1e3'), /not a number/)
  assert.throws(() => minor('0'), /more than nothing/)
  assert.throws(() => minor('-3'), /not a number/)
  assert.throws(() => minor('12', 'euro'), /no currency/)
  assert.throws(() => minor('90071992547409.92'), /more than an amount may be/)
})

test('a percentage is read in hundredths', () => {
  assert.equal(hundredths('5,5'), 550)
  assert.equal(hundredths('20'), 2000)
  assert.equal(decimal('2.1', 2), 210)
  assert.throws(() => hundredths('5.555'), /more than the 2/)
  assert.throws(() => hundredths('-1'), /not a number/)
})

test('a rate is read in thousandths, to three decimals and no further', () => {
  assert.equal(thousandths('9,375'), 9375)
  assert.equal(thousandths('8.875'), 8875)
  assert.equal(thousandths('5,5'), 5500)
  assert.equal(thousandths('20'), 20000)
  assert.equal(thousandths('0'), 0)
  assert.throws(() => thousandths('9.3755'), /more than the 3/)
  assert.throws(() => thousandths('-1'), /not a number/)
})

test('hours are read in whole minutes, past two decimals refused', () => {
  assert.equal(minutes('7,5'), 450)
  assert.equal(minutes('1.25'), 75)
  assert.equal(minutes('1,01'), 61)
  assert.equal(minutes('0.01'), 1)
  assert.equal(minutes('24'), 1440)
  assert.throws(() => minutes('1.333'), /more than the 2/)
  assert.throws(() => minutes('-1'), /not a number/)
  assert.throws(() => minutes('two'), /not a number/)
})

test('the exponents are those the notary holds', () => {
  const surface = readFileSync(new URL('../../../../notary/rs/src/surface.rs', import.meta.url), 'utf8')
  const table = surface.slice(surface.indexOf('INSERT INTO cella.currency'), surface.indexOf('REVOKE ALL ON cella.currency'))
  const parts = [...table.matchAll(/SELECT c, (\d) FROM unnest\(ARRAY\[([^\]]*)\]\)/g)]
  assert.equal(parts.length, 4)
  const codes = parts.flatMap(([, places, list]) => (list.match(/[A-Z]{3}/g) ?? []).map((code) => [code, Number(places)] as const))
  for (const [code, places] of codes) {
    assert.equal(exponent(code), places, code)
  }
  assert.deepEqual(codes.map(([code]) => code).sort(), [...currencies].sort(), 'every code the notary holds, and no other')
  assert.throws(() => exponent('ZZZ'), /no currency ISO 4217 names/)
  assert.throws(() => exponent('constructor'), /no currency/)
})

test('money read from SQL is a whole number held exactly, or refused', async () => {
  const { whole } = await import('../src/money.ts')
  assert.equal(whole('123456'), 123456)
  assert.equal(whole('-42'), -42)
  assert.equal(whole(7), 7)
  assert.equal(whole(null, true), null)
  assert.throws(() => whole(null), /missing/)
  assert.throws(() => whole('12.5'), /no whole amount/)
  assert.throws(() => whole(0.5), /no whole amount/)
  assert.throws(() => whole('9007199254740993'), /no whole amount/)
})

test('a sum of minor units is checked, never rounded past 2^53', async () => {
  const { plus } = await import('../src/money.ts')
  assert.equal(plus(1, 2, -3), 0)
  assert.throws(() => plus(Number.MAX_SAFE_INTEGER, 1), /past what a number holds/)
  // Added exactly: a sum that passes 2^53 on its way and comes back is whole.
  assert.equal(plus(Number.MAX_SAFE_INTEGER, 2, -2), Number.MAX_SAFE_INTEGER)
})
