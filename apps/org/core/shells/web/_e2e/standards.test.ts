// The standards scenario, end to end on a seeded Lanterne: every invoice
// Lanterne issued maps to GOBL by the invoice's codec and back, and to
// UBL and back, the same invoice, its lines, VAT by rate, buyer and
// seller; a GOBL invoice that does not add up exactly is refused, never
// rounded. Julien imports an invoice in UBL, issued in the coop's series
// and posted, and one already due and one priced past the euro's cents
// are refused; an invoice is served in UBL and in GOBL to whoever reads
// it. Every invoice travels over Peppol as BIS Billing 3.0, both
// endpoints named in its UBL, which reads back without them and is
// refused with them, and a send naming a receiver is refused
// while the build binds no access point. Run by `cella test e2e
// standards` on a fresh database.
// covers: invoice invoice-transaction import

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'smol-toml'
import pg from 'pg'
import { country, rounding, type Deps } from '@cella/org-db'
import { printed, send } from '@cella/org-invoice/api'
import { fromGobl, fromUbl, message, participant, standard, toGobl, toUbl, Unmapped } from '@cella/org-invoice/models'
import { imported } from '../src/lib/server/feats/import.ts'
import { reader, sign } from './lanterne.ts'
import { Shell } from './serve.ts'

const fixture = new URL('../../../../fixtures/lanterne/', import.meta.url)
const issued = (parse(readFileSync(new URL('invoice.toml', fixture), 'utf8')) as { invoice: { id: string }[] }).invoice.map((i) => i.id)

const julien = 'julien@lanterne.example'
// The day the scenario runs on, the notary's verdict date, read once it connects.
let day: string
const su = new pg.Client()
const shell = new Shell(su)
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  day = (await app.query<{ day: string }>("SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day")).rows[0].day
})

after(async () => {
  await app.end()
  await shell.stop()
  await su.end()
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

test('every invoice Lanterne issued maps to UBL and back, the same invoice', async () => {
  for (const p of await invoices()) {
    const s = standard(p)
    const xml = toUbl(s, country)
    assert.match(xml, /<cbc:CustomizationID>urn:cen\.eu:en16931:2017#compliant#urn:fdc:peppol\.eu:2017:poacc:billing:3\.0<\/cbc:CustomizationID>/)
    assert.deepEqual(fromUbl(xml, rounding, country), s, `${s.id} round-trips through UBL`)
  }
  // A VAT subtotal, a total or a line's number that says other than its
  // lines is refused, never set aside.
  const xml = toUbl(standard((await invoices())[0]), country)
  const said: [RegExp, string, RegExp][] = [
    [/(<cbc:TaxableAmount currencyID="EUR">)[\d.]+</, '$1999.00<', /its base at [\d.]+%, 999\.00, is not its lines'/],
    [/(<cac:TaxSubtotal>\s*<cbc:TaxableAmount[^>]*>[\d.]+<\/cbc:TaxableAmount>\s*<cbc:TaxAmount currencyID="EUR">)[\d.]+</, '$10.01<', /its VAT at [\d.]+%, 0\.01, is not its lines'/],
    [/(<cbc:TaxExclusiveAmount currencyID="EUR">)[\d.]+</, '$1999.00<', /its total without VAT, 999\.00, is not its lines'/],
    [/(<cbc:PayableAmount currencyID="EUR">)[\d.]+</, '$11.00<', /its payable amount, 1\.00, is not its lines'/],
    [/(<cac:InvoiceLine>\s*<cbc:ID>)1</, '$142<', /line 1 is numbered 42, and GOBL numbers its lines from 1 in their order/],
  ]
  for (const [from, to, why] of said) {
    const changed = xml.replace(from, to)
    assert.notEqual(changed, xml, String(from))
    assert.throws(() => fromUbl(changed, rounding, country), (e) => e instanceof Unmapped && why.test(e.message), String(why))
  }
})

test('Julien imports an invoice in UBL: issued now in the current series and posted; one already due or that does not add up is refused, never rounded', async () => {
  const [p] = await invoices()
  const eve = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  const past = { ...standard(p), due: eve }
  const late = await imported(as(julien), 'ubl', 'late.xml', new TextEncoder().encode(toUbl(past, country)), true)
  assert.equal(late.lines[0].done.state, 'failed')
  assert.equal(late.lines[0].done.reason, `it is due ${eve}, before ${day}, the day it is issued; give it a due date on or after ${day}`)
  const s = { ...standard(p), due: day }
  const xml = toUbl(s, country)
  const dry = await imported(as(julien), 'ubl', 'invoice.xml', new TextEncoder().encode(xml), true)
  assert.deepEqual(dry.lines.map((l) => [l.label, l.done.state]), [[s.id, 'settled']], dry.lines.map((l) => l.done.reason).join('; '))
  const done = await imported(as(julien), 'ubl', 'invoice.xml', new TextEncoder().encode(xml), false)
  assert.equal(done.lines[0].done.state, 'settled', done.lines[0].done.reason)
  const { rows: [made] } = await reader(app, julien).query<{ id: string }>('SELECT id FROM invoice.invoice WHERE bill_to = $1 ORDER BY number DESC LIMIT 1', [s.bill_to])
  assert.notEqual(made.id, s.id, 'it is numbered in the coop\'s series, not the file\'s')
  const [again] = await printed(reader(app, julien), [made.id])
  const issued = standard(again)
  assert.deepEqual(
    { bill_to: issued.bill_to, due: issued.due, bill_address: issued.bill_address, label: issued.label, lines: issued.lines, taxed: issued.taxed, net: issued.net, vat: issued.vat, total: issued.total },
    { bill_to: s.bill_to, due: s.due, bill_address: s.bill_address, label: s.label, lines: s.lines, taxed: s.taxed, net: s.net, vat: s.vat, total: s.total },
  )
  const posted = await reader(app, julien).query('SELECT 1 FROM invoice_transaction.posting WHERE invoice = $1', [made.id])
  assert.ok(posted.rowCount, 'it is posted, as one issued by hand is')
  const off = xml.replace(/(<cac:InvoiceLine>[\s\S]*?<cbc:PriceAmount currencyID="EUR">)([\d.]+)</, '$1$21<')
  const refused = await imported(as(julien), 'ubl', 'off.xml', new TextEncoder().encode(off), false)
  assert.equal(refused.lines[0].done.state, 'failed')
  assert.match(refused.lines[0].done.reason ?? '', /line 1's price: .* more decimals than EUR's 2/)
  const buyer = /(<cac:AccountingCustomerParty>\s*<cac:Party>)([\s\S]*?)(<cac:PartyLegalEntity>)/
  const kept: [string, string, RegExp][] = [
    ['vat.xml', xml.replace(buyer, '$1$2<cac:PartyTaxScheme><cbc:CompanyID>FR40123456789</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>$3'), /its customer's VAT number, FR40123456789, is kept by no field of the invoice/],
    ['endpoint.xml', xml.replace(buyer, '$1<cbc:EndpointID schemeID="0009">98765432100012</cbc:EndpointID>$2$3'), /its customer's Peppol endpoint, 0009:98765432100012, is kept by no field of the invoice/],
    ['abroad.xml', xml.replace(buyer, (_, a: string, b: string, c: string) => `${a}${b.replace('<cbc:IdentificationCode>FR<', '<cbc:IdentificationCode>BE<')}${c}`), /its customer's address is in BE, and the invoice keeps one in FR/],
  ]
  for (const [file, text, why] of kept) {
    assert.notEqual(text, xml, `${file} changes the buyer`)
    const out = await imported(as(julien), 'ubl', file, new TextEncoder().encode(text), true)
    assert.equal(out.lines[0].done.state, 'failed', file)
    assert.match(out.lines[0].done.reason ?? '', why)
  }
})

test('an invoice is served in UBL and in GOBL to whoever reads it, and in no format it has none of', async () => {
  const [p] = await invoices()
  const s = standard(p)
  const xml = await shell.page(`/api/invoices/${s.id}?format=ubl`, julien)
  assert.equal(xml.status, 200)
  assert.equal(xml.type, 'application/xml; charset=utf-8')
  assert.equal(xml.text, toUbl(s, country))
  assert.deepEqual(fromUbl(xml.text, rounding, country), s)
  const json = await shell.page(`/api/invoices/${s.id}?format=gobl`, julien)
  assert.equal(json.type, 'application/json; charset=utf-8')
  assert.deepEqual(JSON.parse(json.text), toGobl(s, country))
  assert.equal((await shell.page(`/api/invoices/${s.id}?format=pdfa`, julien)).status, 404)
  assert.equal((await shell.page('/api/invoices/F-2026-9999?format=ubl', julien)).status, 404)
})

test('every invoice Lanterne issued travels over Peppol as BIS Billing 3.0, both endpoints named in its UBL, which reads back the same invoice but them, refused as the invoice keeps no field for them', async () => {
  const from = participant('0009:12345678900015')
  const to = participant('0009:98765432100012')
  for (const p of await invoices()) {
    const s = standard(p)
    const m = message(s, from, to, country)
    assert.equal(m.profile, 'bis')
    assert.equal(m.key, `${s.id} to 0009:98765432100012`)
    assert.equal(m.document, 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0::2.1')
    assert.equal(m.process, 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0')
    assert.deepEqual([...m.payload.matchAll(/<cbc:EndpointID schemeID="(\d+)">([^<]+)</g)].map((e) => `${e[1]}:${e[2]}`), ['0009:12345678900015', '0009:98765432100012'])
    assert.throws(() => fromUbl(m.payload, rounding, country), /its customer's Peppol endpoint, 0009:98765432100012, is kept by no field of the invoice/, `${s.id}'s message names endpoints the invoice does not keep`)
    assert.deepEqual(fromUbl(m.payload.replace(/<cbc:EndpointID[^>]*>[^<]*<\/cbc:EndpointID>/g, ''), rounding, country), s, `${s.id} reads back from its message but its endpoints`)
  }
})

test('a send naming a Peppol receiver is refused while the build binds no access point, and nothing is sent', async () => {
  const [p] = await invoices()
  const out = await send([{ invoice: p.invoice.id, peppol: '0009:98765432100012' }], as(julien))
  assert.deepEqual(out.refused.map((r) => `${r.reason}. ${r.fix}`), ['this build delivers over no Peppol access point. Send it without a Peppol address, and deliver its UBL another way.'])
  assert.equal(out.applied.length, 0)
})
