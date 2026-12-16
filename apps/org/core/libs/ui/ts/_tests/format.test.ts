// The kit's own format helpers, alone: a figure, a fraction, a duration,
// a day's name, a day and its time together, and a size in bytes. One
// place a figure or a date is formatted, which every kind `Value` draws
// reads. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { amountsIn, bytes, count, currencyIn, currencyOf, exact, figuresIn, hours, perCurrency, money, percent, show, weekday, when } from '../src/models/format.ts'

test('count groups a whole figure by thousands, in the locale', () => {
  assert.equal(count(0), '0')
  assert.equal(count(1234), '1,234')
  assert.equal(count(1_000_000), '1,000,000')
  assert.equal(count(null), '—')
  assert.equal(count(undefined), '—')
  assert.equal(count(''), '—')
})

test('percent reads a figure already in hundreds, suffixed %', () => {
  assert.equal(percent(0), '0%')
  assert.equal(percent(12.5), '12.5%')
  assert.equal(percent(100), '100%')
  assert.equal(percent(33.333), '33.3%')
  assert.equal(percent(null), '—')
})

test('hours reads a duration, suffixed h', () => {
  assert.equal(hours(2), '2 h')
  assert.equal(hours(2.5), '2.5 h')
  assert.equal(hours(0), '0 h')
  assert.equal(hours(null), '—')
})

test('a decimal SQL gives is shown from its string, never through a float', () => {
  assert.equal(percent('12.50'), '12.5%')
  assert.equal(hours('7.50'), '7.5 h')
  assert.equal(count('1234'), '1,234')
  assert.equal(count('9007199254740993'), '9,007,199,254,740,993')
  assert.equal(exact('2.500'), '2.5')
  assert.equal(exact('20.00'), '20')
  assert.equal(exact('0.125'), '0.125')
  assert.equal(exact('12'), '12')
  assert.equal(exact(5.5), '5.5')
  assert.equal(exact(null), '—')
})

test('weekday names a day alone, short, in the locale', () => {
  assert.equal(weekday('2026-11-16'), 'Mon')
  assert.equal(weekday('2026-11-19T09:00'), 'Thu')
  assert.equal(weekday(null), '—')
})

test('when reads a day and its wall-clock time together, never shifted by a time zone', () => {
  assert.equal(when('2026-11-19T14:30'), '19 Nov 2026, 14:30')
  assert.equal(when('2026-11-19'), '19 Nov 2026')
  assert.equal(when(null), '—')
})

test('bytes reads a size as a reader reads it: bytes, KB and MB', () => {
  assert.equal(bytes(1), '1 byte')
  assert.equal(bytes(812), '812 bytes')
  assert.equal(bytes(24_000), '24 KB')
  assert.equal(bytes(2_400), '2.4 KB')
  assert.equal(bytes(1_234_567), '1.2 MB')
  assert.equal(bytes(3_000_000_000), '3 GB')
  assert.equal(bytes(null), '—')
})

test('show dispatches percent and hours as Value does', () => {
  assert.equal(show(12.5, 'percent'), '12.5%')
  assert.equal(show(2.5, 'hours'), '2.5 h')
})

test('a money cell is in the currency its row names, and the base where it names none', () => {
  assert.equal(currencyOf({ currency: 'ISK' }), 'ISK')
  assert.equal(currencyOf({ currency: 'isk' }), undefined)
  assert.equal(currencyOf({}), undefined)
  assert.equal(show(5000, 'money', currencyOf({ currency: 'ISK' })), money(5000, 'ISK'))
  assert.equal(show(123456, 'money', currencyOf({})), money(123456))
  assert.notEqual(money(5000, 'ISK'), money(5000))
})

test('a line and a total of a document are in its currency, a row naming its own in that', () => {
  assert.equal(currencyIn({ amount: 5000 }, 'ISK'), 'ISK')
  assert.equal(currencyIn(null, 'KWD'), 'KWD')
  assert.equal(currencyIn({ currency: 'USD' }, 'ISK'), 'USD')
  assert.equal(currencyIn({}), undefined)
  assert.equal(show(5000, 'money', currencyIn(null, 'ISK')), money(5000, 'ISK'))
})

// Every place a row's amount is drawn, a list's, a table's, a card's, a
// calendar's and an ordered list's cells, and a table's totals, hands
// the currency on, so none falls back to the base for a row or a
// document that names its own.
test('every cell and card that draws a row\'s amount passes its currency', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
  for (const f of ['Table', 'Collection', 'Calendar', 'Ordered', 'Tile']) {
    const src = read(`../src/components/${f}.svelte`)
    const drawn = [...src.matchAll(/<(?:Cell|Value) value=\{(?:c\.value\(row\)|t\.value)\}[^>]*>/g)].map((m) => m[0])
    assert.ok(drawn.length, `${f} draws a row's values`)
    for (const d of drawn) {
      assert.match(d, /currency=/, `${f}: ${d}`)
    }
  }
})

test('sums are per currency, never one figure of unlike ones, each figure and text in its own', () => {
  const rows = [{ c: 'EUR', a: 100_00 }, { c: 'ISK', a: 5000 }, { c: 'EUR', a: Number.MAX_SAFE_INTEGER - 100_00 }]
  assert.deepEqual(perCurrency(rows, (r) => r.c, (r) => r.a), [{ currency: 'EUR', amount: Number.MAX_SAFE_INTEGER }, { currency: 'ISK', amount: 5000 }])
  assert.throws(() => perCurrency([...rows, { c: 'EUR', a: 1 }], (r) => r.c, (r) => r.a), /past what a number holds/)
  assert.deepEqual(figuresIn('Owes', [{ currency: 'EUR', amount: 100 }]).map((f) => [f.label, f.currency]), [['Owes', 'EUR']])
  assert.deepEqual(figuresIn('Owes', [{ currency: 'EUR', amount: 100 }, { currency: 'ISK', amount: 5 }]).map((f) => [f.label, f.currency]), [['Owes, EUR', 'EUR'], ['Owes, ISK', 'ISK']])
  assert.equal(amountsIn([{ currency: 'EUR', amount: '12345' }, { currency: 'ISK', amount: '5000' }]), `${money(12345, 'EUR')} · ${money(5000, 'ISK')}`)
  assert.equal(amountsIn(null), '')
})
