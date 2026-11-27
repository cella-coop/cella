// Each country's VAT rates: France's and Spain's standard and reduced
// rates and the United States' none, the build's country's standard rate
// where a form leaves a line's rate empty, and a country the library holds
// no rates for refused by its code. Run by `cella test slice vat`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { country, type Form } from '@cella/org-db'
import { lines, rates, standard } from '../src/index.ts'

// A form whose fields each hold the values given, in order.
const form = (fields: Record<string, string[]>): Form => ({
  get: (name) => fields[name]?.[0] ?? '',
  all: (name) => fields[name] ?? [],
  file: () => null,
})

test('France\'s and Spain\'s rates, each its standard first and its reduced ones highest first, and none in the United States', () => {
  assert.deepEqual(rates.FR, { standard: '20', reduced: ['10', '5.5', '2.1'] })
  assert.deepEqual(rates.ES, { standard: '21', reduced: ['10', '4'] })
  assert.deepEqual(rates.US, { standard: '0', reduced: [] })
  for (const held of Object.values(rates)) {
    const all = [held.standard, ...held.reduced].map(Number)
    assert.deepEqual(all, [...all].sort((a, b) => b - a))
  }
})

test('the standard rate is the build\'s country\'s unless another is named, and a country with none is refused', () => {
  assert.equal(standard(), rates[country].standard)
  assert.equal(standard('ES'), '21')
  assert.equal(standard('US'), '0')
  assert.throws(() => standard('GB'), /the VAT library holds no rates for GB/)
  assert.throws(() => standard('toString'), /the VAT library holds no rates for toString/)
})

test('a line whose rate is left empty takes the build\'s standard rate, or the one named, and a typed rate stands', () => {
  const typed = form({ description: ['Design', 'Print'], quantity: ['2', ''], unit_price: ['100', '12,50'], vat_rate: ['', '10'] })
  assert.deepEqual(lines(typed).map((l) => l.vat_rate), [Number(rates[country].standard) * 100, 1000])
  assert.deepEqual(lines(typed, standard('ES')), [
    { description: 'Design', quantity: '2', unit_price: 10000, vat_rate: 2100 },
    { description: 'Print', quantity: '1', unit_price: 1250, vat_rate: 1000 },
  ])
})
