// The standards scenario, end to end on a seeded Lanterne: every invoice
// Lanterne issued maps to GOBL by the invoice's codec and back, the same
// invoice, its lines, VAT by rate, buyer and seller; a GOBL invoice that
// does not add up exactly is refused, never rounded. Run by `cella test`
// on a fresh database.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'smol-toml'
import pg from 'pg'
import { country, rounding } from '@cella/org-db'
import { printed } from '@cella/org-invoice/api'
import { fromGobl, standard, toGobl, Unmapped } from '@cella/org-invoice/models'
import { reader } from './lanterne.ts'

const fixture = new URL('../../../../fixtures/lanterne/', import.meta.url)
const issued = (parse(readFileSync(new URL('invoice.toml', fixture), 'utf8')) as { invoice: { id: string }[] }).invoice.map((i) => i.id)

const julien = 'julien@lanterne.example'
let app: pg.Client

before(async () => {
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
})

const invoices = async () => printed(reader(app, julien), issued)

test('every invoice Lanterne issued maps to GOBL and back, the same invoice', async () => {
  const all = await invoices()
  assert.equal(all.length, issued.length, 'Julien reads every invoice')
  for (const p of all) {
    const s = standard(p)
    const doc = toGobl(s, country)
    assert.equal(doc.$schema, 'https://gobl.org/draft-0/bill/invoice')
    assert.equal(doc.totals.payable, doc.totals.total_with_tax)
    assert.deepEqual(fromGobl(doc, rounding, country), s, `${s.id} round-trips through GOBL`)
  }
})

test('a GOBL invoice that does not add up exactly is refused with why, never rounded', async () => {
  const [p] = await invoices()
  const doc = toGobl(standard(p), country)
  const line = doc.lines[0]
  const priced = { ...doc, lines: [{ ...line, item: { ...line.item, price: `${line.item.price}1` } }, ...doc.lines.slice(1)] }
  assert.throws(() => fromGobl(priced, rounding, country), (e) => e instanceof Unmapped && /line 1's price: .* more decimals than EUR's 2/.test(e.message))
  const summed = { ...doc, totals: { ...doc.totals, sum: '1.00' } }
  assert.throws(() => fromGobl(summed, rounding, country), /its sum, 1\.00, is not its lines'/)
  const taxed = { ...doc, totals: { ...doc.totals, tax: '0.01' } }
  assert.throws(() => fromGobl(taxed, rounding, country), /its VAT, 0\.01, is not its lines' VAT each rounded alone/)
  // Every other amount it states is judged against its lines, never set aside.
  const taxes = doc.totals.taxes
  assert.ok(taxes?.categories[0]?.rates.length, `${doc.code} lists its VAT by rate`)
  const [vat] = taxes.categories
  const [first] = vat.rates
  const lined = (more: object): typeof doc => ({ ...doc, lines: [{ ...line, ...more }, ...doc.lines.slice(1)] })
  const rated = (rates: typeof vat.rates, amount = vat.amount): typeof doc => ({ ...doc, totals: { ...doc.totals, taxes: { ...taxes, categories: [{ ...vat, rates, amount }] } } })
  const paid = (payment: object) => ({ ...doc, payment }) as typeof doc
  const noted = (notes: object[]) => ({ ...doc, notes }) as typeof doc
  const said: [typeof doc, RegExp][] = [
    [{ ...doc, totals: { ...doc.totals, total: '999.00' } }, /its total without VAT, 999\.00, is not its lines'/],
    [{ ...doc, totals: { ...doc.totals, payable: '1.00' } }, /its payable amount, 1\.00, is not its lines'/],
    [rated([{ ...first, base: '999.00' }, ...vat.rates.slice(1)]), /its base at [\d.]+%, 999\.00, is not its lines'/],
    [rated([{ ...first, amount: '0.01' }, ...vat.rates.slice(1)]), /its VAT at [\d.]+%, 0\.01, is not its lines'/],
    [rated([{ ...first, percent: '7.7%' }, ...vat.rates.slice(1)]), /its VAT at 7\.7% is at a rate none of its lines carry/],
    [rated([...vat.rates, first]), /its VAT at [\d.]+% is listed twice/],
    [rated(vat.rates.slice(1)), /its lines carry VAT at [\d.]+%, and it lists no VAT at that rate/],
    [rated(vat.rates, '0.01'), /its VAT category's amount, 0\.01, is not its lines'/],
    [{ ...doc, totals: { ...doc.totals, taxes: { ...taxes, sum: '0.01' } } }, /its taxes' sum, 0\.01, is not its lines'/],
    [{ ...doc, totals: { ...doc.totals, taxes: { ...taxes, categories: [vat, { code: 'IRPF', rates: [], amount: '0.00' }] } } }, /it carries a tax, IRPF, the invoice keeps no field for/],
    [{ ...doc, payment: { terms: { due_dates: [{ date: '2026-12-01', amount: '1.00', percent: '100%' }] } } }, /its amount due 2026-12-01, 1\.00, is not its lines'/],
    [{ ...doc, payment: { terms: { due_dates: [{ date: '2026-12-01' }, { date: '2027-01-01' }] } } }, /it is due on 2 days, and the invoice keeps one/],
    // What its payment terms and notes hold is kept or refused, never dropped.
    [paid({ terms: { due_dates: [{ date: '2026-12-01', amount: doc.totals.payable, percent: '50%' }] } }), /its percent due 2026-12-01, 50%, is not the whole, 100%/],
    [paid({ terms: { due_dates: [{ date: '', amount: doc.totals.payable }] } }), /it is due on no day/],
    [paid({ terms: { due_dates: [{ date: '2026-12-01', notes: 'in two parts' }] } }), /its due date's notes is kept by no field of the invoice/],
    [paid({ terms: { key: 'instant', due_dates: [{ date: '2026-12-01' }] } }), /its payment terms' key is kept by no field of the invoice/],
    [paid({ instructions: { key: 'credit-transfer' } }), /its payment's instructions is kept by no field of the invoice/],
    [noted([{ key: 'general', text: 'Season posters' }, { key: 'general', text: 'Paid in advance' }]), /it carries 2 notes, and the invoice keeps one/],
    [noted([{ key: 'reason', text: 'Season posters' }]), /its note is a reason note, and the invoice keeps only a general one/],
    [noted([{ text: 'Season posters' }]), /its note is under no key/],
    [noted([{ key: 'general', code: 'AAI', text: 'Season posters' }]), /its note's code is kept by no field of the invoice/],
    // What a line holds is kept or refused, never dropped.
    [lined({ taxes: [...(line.taxes ?? []), { cat: 'GST', percent: '10%' }] }), /line 1 carries a tax, GST at 10%, the invoice keeps no field for/],
    [lined({ taxes: (line.taxes ?? []).map((t) => ({ ...t, ext: { 'untdid-tax-category': 'Z' } })) }), /line 1's VAT's ext is kept by no field of the invoice/],
    [lined({ total: '1.00' }), /line 1's total, 1\.00, is not its sum/],
    [lined({ i: 42 }), /line 1 is numbered 42, and the invoice numbers its lines from 1 in their order/],
    [lined({ discounts: [{ percent: '10%', amount: '1.00' }] }), /line 1's discounts is kept by no field of the invoice/],
    [lined({ item: { ...line.item, unit: 'h' } }), /line 1's item's unit is kept by no field of the invoice/],
  ]
  for (const [changed, why] of said) {
    assert.throws(() => fromGobl(changed, rounding, country), (e) => e instanceof Unmapped && why.test(e.message), String(why))
  }
  // A line carries VAT exactly where its invoice names VAT: an untaxed line
  // is never read as one at 0%, nor one at 0% as untaxed, both ways.
  assert.throws(() => fromGobl(lined({ taxes: undefined }), rounding, country), (e) => e instanceof Unmapped && /line 1 carries no VAT, and the invoice names VAT/.test(e.message))
  assert.throws(() => fromGobl(lined({ taxes: [{ cat: 'VAT' }] }), rounding, country), (e) => e instanceof Unmapped && /line 1's VAT names no rate/.test(e.message))
  const { tax: _tax, taxes: _taxes, ...untaxed } = doc.totals
  const net = doc.totals.sum
  const plain: typeof doc = {
    ...doc,
    lines: doc.lines.map(({ taxes: _t, ...l }) => l),
    totals: { ...untaxed, total_with_tax: net, payable: net },
    ...(doc.payment ? { payment: { terms: { due_dates: (doc.payment.terms?.due_dates ?? []).map((d) => ({ ...d, amount: net })) } } } : {}),
  }
  assert.equal(fromGobl(plain, rounding, country).vat, null, 'an invoice naming no VAT, its lines untaxed, reads as one carrying none')
  const zeroed: typeof doc = { ...plain, lines: [{ ...plain.lines[0], taxes: [{ cat: 'VAT', percent: '0%' }] }, ...plain.lines.slice(1)] }
  assert.throws(() => fromGobl(zeroed, rounding, country), (e) => e instanceof Unmapped && /line 1 carries VAT at 0%, and the invoice names no VAT/.test(e.message))
  const credit = { ...doc, type: 'credit-note' as const }
  assert.throws(() => fromGobl(credit, rounding, country), /it is a credit-note, and only an invoice is read/)
})

test('a GOBL invoice whose parties hold what the invoice keeps no field for is refused by its path, never dropped', async () => {
  const [p] = await invoices()
  const doc = toGobl(standard(p), country)
  const buyer = (more: object): typeof doc => ({ ...doc, customer: { name: '', ...doc.customer, ...more } })
  const seller = (more: object): typeof doc => ({ ...doc, supplier: { ...doc.supplier, ...more } })
  const refusals: [typeof doc, RegExp][] = [
    [buyer({ tax_id: { country: 'FR', code: '40123456789' } }), /its customer's VAT number, FR40123456789, is kept by no field of the invoice/],
    [buyer({ identities: [{ type: 'SIREN', code: '123456789' }] }), /its customer's identity, SIREN 123456789, is kept by no field/],
    [buyer({ inboxes: [{ key: 'peppol', scheme: '0009', code: '98765432100012' }] }), /its customer's Peppol endpoint, 0009:98765432100012, is kept by no field/],
    [buyer({ addresses: [{ street: '1 rue de Paris', country }, { street: '2 rue de Lyon', country }] }), /its customer's second address is kept by no field/],
    [buyer({ addresses: [{ street: '1 rue de Paris', region: 'Île-de-France', country }] }), /its customer's address's region, Île-de-France, is kept by no field/],
    [buyer({ addresses: [{ street: 'Rue Neuve 1', country: 'BE' }] }), /its customer's address is in BE, and the invoice keeps one in FR/],
    [buyer({ emails: [{ addr: 'hello+test@cella.coop' }] }), /its customer's emails is kept by no field/],
    [seller({ inboxes: [{ key: 'peppol', scheme: '0009', code: '12345678900015' }] }), /its supplier's Peppol endpoint, 0009:12345678900015, is kept by no field/],
    [seller({ identities: [...(doc.supplier.identities ?? []), { type: 'RCS', code: 'Bobigny' }] }), /its supplier's identity, RCS Bobigny, is kept by no field/],
    [seller({ addresses: [{ street: '1 rue de Paris', locality: 'Montreuil', country }] }), /its supplier's address's locality, Montreuil, is kept by no field/],
  ]
  for (const [changed, why] of refusals) {
    assert.throws(() => fromGobl(changed, rounding, country), (e) => e instanceof Unmapped && why.test(e.message), String(why))
  }
})
