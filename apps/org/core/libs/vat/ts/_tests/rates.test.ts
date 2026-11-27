// Each country's VAT rates: France's, Spain's and the UK's standard and
// reduced rates, the United States' none and Canada's by province, the
// build's country's standard rate where a form leaves a line's rate empty,
// a typed rate to the thousandth sent in thousandths, and a country the
// library holds no rates for refused by its code. Run by `cella test slice vat`.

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

test('France\'s, Spain\'s and the UK\'s rates, each its standard first and its reduced ones highest first, none in the United States and Canada\'s by province', () => {
  assert.deepEqual(rates.FR, { standard: '20', reduced: ['10', '5.5', '2.1'] })
  assert.deepEqual(rates.ES, { standard: '21', reduced: ['10', '4'] })
  assert.deepEqual(rates.US, { standard: '0', reduced: [] })
  assert.deepEqual(rates.GB, { standard: '20', reduced: ['5', '0'] })
  assert.deepEqual(rates.CA, { standard: '5', reduced: ['0'] })
  for (const held of Object.values(rates)) {
    const all = [held.standard, ...held.reduced].map(Number)
    assert.deepEqual(all, [...all].sort((a, b) => b - a))
  }
})

test('the standard rate is the build\'s country\'s unless another is named, and a country with none is refused', () => {
  assert.equal(standard(), rates[country].standard)
  assert.equal(standard('ES'), '21')
  assert.equal(standard('US'), '0')
  assert.equal(standard('GB'), '20')
  // A province's own where it levies one beside the country's or in its
  // place, else its country's.
  assert.deepEqual(['CA-QC', 'CA-ON', 'CA-NS', 'CA-NB', 'CA-BC', 'CA-AB', 'CA'].map((p) => standard(p)), ['14.975', '13', '14', '15', '5', '5', '5'])
  assert.throws(() => standard('DE-BY'), /the VAT library holds no rates for DE-BY/)
  assert.throws(() => standard('DE'), /the VAT library holds no rates for DE/)
  assert.throws(() => standard('toString'), /the VAT library holds no rates for toString/)
})

test('a line whose rate is left empty takes the build\'s standard rate, or the one named, and a typed rate stands', () => {
  const typed = form({ description: ['Design', 'Print'], quantity: ['2', ''], unit_price: ['100', '12,50'], vat_rate: ['', '10'] })
  assert.deepEqual(lines(typed).map((l) => l.vat_thousandths), [Number(rates[country].standard) * 1000, 10000])
  assert.deepEqual(lines(typed, standard('ES')), [
    { description: 'Design', quantity: '2', unit_price: 10000, vat_thousandths: 21000 },
    { description: 'Print', quantity: '1', unit_price: 1250, vat_thousandths: 10000 },
  ])
})

test('a typed rate holds three decimals of a percent, sent in thousandths, and a fourth is refused', () => {
  const typed = (rate: string) => form({ description: ['Signs'], quantity: ['1'], unit_price: ['80'], vat_rate: [rate] })
  assert.deepEqual(lines(typed('8,875')).map((l) => l.vat_thousandths), [8875])
  assert.deepEqual(lines(typed('9.375')).map((l) => l.vat_thousandths), [9375])
  assert.deepEqual(lines(typed('5,5')).map((l) => l.vat_thousandths), [5500])
  assert.throws(() => lines(typed('8.8755')), /more than the 3 it may have/)
})
