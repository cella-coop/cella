// Each jurisdiction's levies: France's, Spain's and the UK's VAT, its
// standard and reduced rates, the United States' none and Canada's by
// province, the GST alone, the HST in its place, or a provincial levy
// stacked on it; the build's standard rate where a form leaves a line's
// rate empty, a typed rate to the thousandth sent in thousandths, each
// stacked levy's rate on a line that bears VAT, and a country the library
// holds no rates for refused by its code; a levy named by its tax, as an
// expense names it, read from its own field and refused where the
// jurisdiction stacks no such levy. Run by `cella test slice vat`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { country, type Form } from '@cella/org-db'
import { levied, levies, lined, lines, named, stack, standard, taxed, unlevied, unstacked } from '../src/index.ts'

// A form whose fields each hold the values given, in order.
const form = (fields: Record<string, string[]>): Form => ({
  get: (name) => fields[name]?.[0] ?? '',
  all: (name) => fields[name] ?? [],
  file: () => null,
})

test('France\'s, Spain\'s and the UK\'s VAT, each its standard rate first and its reduced ones highest first, none in the United States and Canada\'s by province', () => {
  assert.deepEqual(levies.FR, [{ levy: 'vat', name: 'VAT', standard: '20', reduced: ['10', '5.5', '2.1'] }])
  assert.deepEqual(levies.ES, [{ levy: 'vat', name: 'VAT', standard: '21', reduced: ['10', '4'] }])
  assert.deepEqual(levies.US, [{ levy: 'vat', name: 'VAT', standard: '0', reduced: [] }])
  assert.deepEqual(levies.GB, [{ levy: 'vat', name: 'VAT', standard: '20', reduced: ['5', '0'] }])
  assert.deepEqual(levies.CA, [{ levy: 'vat', name: 'GST', standard: '5', reduced: ['0'] }])
  for (const held of Object.values(levies)) {
    assert.equal(held[0].levy, 'vat', 'every jurisdiction\'s first levy is its VAT')
    assert.equal(new Set(held.map((l) => l.levy)).size, held.length, 'no levy twice')
    for (const l of held) {
      const all = [l.standard, ...l.reduced].map(Number)
      assert.deepEqual(all, [...all].sort((a, b) => b - a))
    }
  }
})

test('a province levies the GST alone, the HST in its place, or its own beside it, each apart', () => {
  const shown = (of: string) => stack(of).map((l) => `${l.levy} ${l.name} ${l.standard}`)
  assert.deepEqual(shown('CA-AB'), ['vat GST 5'])
  assert.deepEqual(shown('CA-ON'), ['vat HST 13'])
  assert.deepEqual(shown('CA-NS'), ['vat HST 14'])
  assert.deepEqual(shown('CA-QC'), ['vat GST 5', 'qst QST 9.975'])
  assert.deepEqual(shown('CA-BC'), ['vat GST 5', 'pst PST 7'])
  assert.deepEqual(shown('CA-SK'), ['vat GST 5', 'pst PST 6'])
  assert.deepEqual(shown('CA-MB'), ['vat GST 5', 'pst RST 7'])
  assert.equal(named('qst', 'CA-QC'), 'QST')
  assert.equal(named('vat', 'CA-ON'), 'HST')
  assert.equal(named('qst', 'FR'), 'qst')
})

test('the standard rate is the build\'s VAT\'s unless another jurisdiction is named, and a country with none is refused', () => {
  assert.equal(standard(), levies[country][0].standard)
  assert.equal(standard('ES'), '21')
  assert.equal(standard('US'), '0')
  assert.equal(standard('GB'), '20')
  assert.deepEqual(['CA-QC', 'CA-ON', 'CA-NS', 'CA-NB', 'CA-BC', 'CA-AB', 'CA'].map((p) => standard(p)), ['5', '13', '14', '15', '5', '5', '5'])
  assert.throws(() => standard('DE-BY'), /the VAT library holds no rates for DE-BY/)
  assert.throws(() => standard('DE'), /the VAT library holds no rates for DE/)
  assert.throws(() => standard('toString'), /the VAT library holds no rates for toString/)
})

test('a line whose rate is left empty takes the build\'s standard rate, or the one named, and a typed rate stands', () => {
  const typed = form({ description: ['Design', 'Print'], quantity: ['2', ''], unit_price: ['100', '12,50'], vat_rate: ['', '10'] })
  assert.deepEqual(lines(typed).map((l) => l.vat_thousandths), [Number(levies[country][0].standard) * 1000, 10000])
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

test('a build whose jurisdiction stacks no levy declares no field for one and types none on a line', () => {
  const stacked = stack().slice(1)
  assert.deepEqual(Object.keys(lined).filter((k) => !['description', 'quantity', 'unit_price', 'vat_rate'].includes(k)), stacked.map((l) => `${l.levy}_rate`))
  if (!stacked.length) {
    assert.deepEqual(taxed(form({ description: ['Design'], unit_price: ['100'], vat_rate: ['20'] })).stacked, [])
  }
})

test('a levy stacked on a line names a line the request holds, a levy the jurisdiction stacks, whole thousandths and once each', () => {
  const qc = (stacked: Parameters<typeof unstacked>[0], count = 2) => unstacked(stacked, count, 'CA-QC')?.reason ?? null
  assert.equal(qc([{ line: 1, levy: 'qst', thousandths: 9975 }, { line: 2, levy: 'qst', thousandths: 0 }]), null)
  assert.equal(qc([{ line: 3, levy: 'qst', thousandths: 9975 }]), 'no line 3, of the 2 the request holds, to stack qst on')
  assert.equal(qc([{ line: 1, levy: 'pst', thousandths: 7000 }]), 'the jurisdiction stacks no levy pst on its VAT')
  assert.equal(qc([{ line: 1, levy: 'vat', thousandths: 5000 }]), 'the jurisdiction stacks no levy vat on its VAT')
  assert.equal(qc([{ line: 1, levy: 'qst', thousandths: 9975.5 }]), 'line 1\'s qst rate is 9975.5 thousandths of a percent')
  assert.equal(qc([{ line: 1, levy: 'qst', thousandths: 9975 }, { line: 1, levy: 'qst', thousandths: 9975 }]), 'line 1 stacks qst twice')
  assert.deepEqual(unstacked([{ line: 1, levy: 'qst', thousandths: 9975 }], 1, 'FR'), {
    reason: 'the jurisdiction stacks no levy qst on its VAT',
    fix: 'Carry the tax as the line\'s own rate.',
  })
})

test('a Quebec line takes the QST at its standard rate beside its GST, a typed one where it names one, and none where it bears no GST', () => {
  const typed = form({ description: ['Website', 'Books', 'Export'], unit_price: ['4000', '100', '500'], vat_rate: ['', '', '0'], qst_rate: ['', '0', ''] })
  const { lines: made, stacked } = taxed(typed, undefined, 'CA-QC')
  assert.deepEqual(made.map((l) => l.vat_thousandths), [5000, 5000, 0])
  assert.deepEqual(stacked, [
    { line: 1, levy: 'qst', thousandths: 9975 },
    { line: 2, levy: 'qst', thousandths: 0 },
  ])
})

test('a levy named by its tax is one the jurisdiction stacks, in whole minor units, once', () => {
  const qc = (named: Parameters<typeof unlevied>[0]) => unlevied(named, 'CA-QC')?.reason ?? null
  assert.equal(qc([{ levy: 'qst', cents: 9975 }]), null)
  assert.equal(qc([{ levy: 'qst', cents: 0 }]), null)
  assert.equal(qc([{ levy: 'pst', cents: 700 }]), 'the jurisdiction stacks no levy pst on its VAT')
  assert.equal(qc([{ levy: 'vat', cents: 500 }]), 'the jurisdiction stacks no levy vat on its VAT')
  assert.equal(qc([{ levy: 'qst', cents: 99.75 }]), 'the qst is 99.75 minor units')
  assert.equal(qc([{ levy: 'qst', cents: -1 }]), 'the qst is -1 minor units')
  assert.equal(qc([{ levy: 'qst', cents: 1 }, { levy: 'qst', cents: 2 }]), 'qst is named twice')
  assert.equal(unlevied([{ levy: 'pst', cents: 700 }], 'CA-BC'), null)
  assert.deepEqual(unlevied([{ levy: 'qst', cents: 9975 }], 'FR'), {
    reason: 'the jurisdiction stacks no levy qst on its VAT',
    fix: 'Carry the tax as the VAT\'s amount.',
  })
})

test('a Quebec form types the QST by its tax in its own field, one left empty or at nothing left out', () => {
  assert.deepEqual(levied(form({ qst: ['99.75'] }), 'CA-QC'), [{ levy: 'qst', cents: 9975 }])
  assert.deepEqual(levied(form({ qst: [''] }), 'CA-QC'), [])
  assert.deepEqual(levied(form({ qst: ['0,00'] }), 'CA-QC'), [])
  assert.deepEqual(levied(form({ pst: ['7'] }), 'CA-BC'), [{ levy: 'pst', cents: 700 }])
  assert.deepEqual(levied(form({ qst: ['99.75'] }), 'FR'), [], 'a jurisdiction that stacks nothing reads no levy')
})
