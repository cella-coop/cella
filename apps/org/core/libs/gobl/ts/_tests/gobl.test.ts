// GOBL's decimals as cella reads and writes them: an amount in a
// currency's own decimals and back, refused past them and never rounded;
// a percentage and a quantity by their digits alone; a line's amount and
// VAT rounded as the notary rounds them; an address's lines to GOBL's
// parts and back, the same lines; and an invoice to UBL and back, what
// GOBL's parts cannot hold refused by name. Run by `cella test slice gobl`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { address, amount, fromUbl, lines, minor, percent, plain, rate, schema, tax, times, toUbl, type Invoice } from '../src/index.ts'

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

test('a UBL invoice is read into GOBL\'s parts and written back the same; what they cannot hold is refused by name', () => {
  const doc: Invoice = {
    $schema: schema,
    type: 'standard',
    series: 'F-2026',
    code: '0044',
    issue_date: '2026-07-21',
    currency: 'EUR',
    supplier: { name: 'Lanterne & Co', tax_id: { country: 'FR', code: '12123456789' }, identities: [{ type: 'SIREN', code: '123456789' }], addresses: [{ street: '14 rue des Graviers', country: 'FR' }] },
    customer: { name: 'Compagnie Mauve Horizon', addresses: [{ street: '5 passage Thiéré', code: '75011', locality: 'Paris', country: 'FR' }], inboxes: [{ key: 'peppol', scheme: '0009', code: '12345678900017' }] },
    lines: [{ i: 1, quantity: '2.5', item: { name: 'Posters <A2>', price: '100.00' }, sum: '250.00', taxes: [{ cat: 'VAT', percent: '20%' }], total: '250.00' }],
    payment: { terms: { due_dates: [{ date: '2026-08-20', amount: '300.00', percent: '100%' }] } },
    totals: { sum: '250.00', total: '250.00', taxes: { categories: [{ code: 'VAT', rates: [{ base: '250.00', percent: '20%', amount: '50.00' }], amount: '50.00' }], sum: '50.00' }, tax: '50.00', total_with_tax: '300.00', payable: '300.00' },
    notes: [{ key: 'general', text: 'Season posters' }],
  }
  const xml = toUbl(doc)
  assert.match(xml, /<cbc:Name>Posters &lt;A2&gt;<\/cbc:Name>/)
  assert.match(xml, /<cbc:EndpointID schemeID="0009">12345678900017<\/cbc:EndpointID>/)
  assert.deepEqual(fromUbl(xml), doc)
  assert.throws(() => fromUbl(xml.replace('<cac:TaxTotal>', '<cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator></cac:AllowanceCharge>\n<cac:TaxTotal>')), /it holds AllowanceCharge, which cella does not read/)
  assert.throws(() => fromUbl(xml.replace('<cbc:InvoiceTypeCode>380', '<cbc:InvoiceTypeCode>381')), /only a commercial invoice, 380, is read/)
  assert.throws(() => fromUbl(xml.replace('<cbc:PriceAmount currencyID="EUR">', '<cbc:PriceAmount currencyID="NOK">')), /line 1's price is in NOK, not EUR/)
  assert.throws(() => fromUbl('<Invoice><cbc:ID>1</Invoice>'), /malformed at line 1: cbc:ID is closed by Invoice/)
  assert.throws(() => fromUbl('<CreditNote/>'), /it is a CreditNote, and only a UBL Invoice is read/)
})

test('a UBL invoice not subject to VAT is read with no tax, and one whose exemption states a tax or another base is refused', () => {
  const doc: Invoice = {
    $schema: schema,
    type: 'standard',
    code: '8',
    issue_date: '2026-07-21',
    currency: 'EUR',
    supplier: { name: 'Lanterne & Co' },
    customer: { name: 'Compagnie Mauve Horizon' },
    lines: [{ i: 1, quantity: '1', item: { name: 'Posters', price: '100.00' }, sum: '100.00', total: '100.00' }],
    totals: { sum: '100.00', total: '100.00', total_with_tax: '100.00', payable: '100.00' },
  }
  const xml = toUbl(doc)
  assert.match(xml, /<cbc:ID>O<\/cbc:ID>/)
  assert.deepEqual(fromUbl(xml), doc)
  const subtotal = /(<cac:TaxSubtotal>[\s\S]*?<\/cac:TaxSubtotal>)/
  const refused: [RegExp, string, RegExp][] = [
    [/(<cbc:TaxableAmount currencyID="EUR">)100\.00/, '$1999.00', /its taxable amount, 999\.00, is not the sum of its lines, 100\.00/],
    [/(<cac:TaxSubtotal>\s*<cbc:TaxableAmount[^>]*>[\d.]+<\/cbc:TaxableAmount>\s*<cbc:TaxAmount currencyID="EUR">)0\.00/, '$15.00', /it is not subject to VAT, and its tax is 5\.00/],
    [/(<cac:TaxTotal>\s*<cbc:TaxAmount currencyID="EUR">)0\.00/, '$15.00', /it is not subject to VAT, and its VAT is 5\.00/],
    [subtotal, '$1$1', /it is not subject to VAT and lists more than one tax/],
  ]
  for (const [from, to, why] of refused) {
    const changed = xml.replace(from, to)
    assert.notEqual(changed, xml, String(from))
    assert.throws(() => fromUbl(changed), why)
  }
})

test('a UBL invoice holding a value its parts have no place for is refused by its path, never dropped', () => {
  const doc: Invoice = {
    $schema: schema,
    type: 'standard',
    code: '7',
    issue_date: '2026-07-21',
    currency: 'EUR',
    supplier: { name: 'Lanterne & Co', tax_id: { country: 'FR', code: '12123456789' }, identities: [{ type: 'SIREN', code: '123456789' }] },
    customer: { name: 'Compagnie Mauve Horizon', inboxes: [{ key: 'peppol', scheme: '0009', code: '12345678900017' }] },
    lines: [{ i: 1, quantity: '1', item: { name: 'Posters', price: '100.00' }, sum: '100.00', taxes: [{ cat: 'VAT', percent: '20%' }], total: '100.00' }],
    totals: { sum: '100.00', total: '100.00', taxes: { categories: [{ code: 'VAT', rates: [{ base: '100.00', percent: '20%', amount: '20.00' }], amount: '20.00' }], sum: '20.00' }, tax: '20.00', total_with_tax: '120.00', payable: '120.00' },
  }
  const xml = toUbl(doc)
  assert.deepEqual(fromUbl(xml), doc)
  // An element with nothing in it holds no value, and is no refusal.
  assert.deepEqual(fromUbl(xml.replace('<cbc:DocumentCurrencyCode>', '<cbc:BuyerReference/>\n<cbc:DocumentCurrencyCode>')), doc)
  const refused: [string, string, RegExp][] = [
    ['<cbc:DocumentCurrencyCode>', '<cbc:BuyerReference>PO-17</cbc:BuyerReference>\n<cbc:DocumentCurrencyCode>', /it holds BuyerReference, which cella does not read/],
    ['<cac:TaxTotal>', '<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode></cac:PaymentMeans>\n<cac:TaxTotal>', /it holds PaymentMeans, which cella does not read/],
    ['<cac:PartyLegalEntity>', '<cac:PartyIdentification><cbc:ID>GLN-1</cbc:ID></cac:PartyIdentification>\n<cac:PartyLegalEntity>', /it holds AccountingSupplierParty\/Party\/PartyIdentification, which cella does not read/],
    ['<cbc:RegistrationName>Compagnie', '<cbc:CompanyLegalForm>SCOP</cbc:CompanyLegalForm><cbc:RegistrationName>Compagnie', /it holds AccountingCustomerParty\/Party\/PartyLegalEntity\/CompanyLegalForm/],
    ['<cbc:Percent>20</cbc:Percent>', '<cbc:Percent>20</cbc:Percent><cbc:TaxExemptionReason>Article 261</cbc:TaxExemptionReason>', /it holds TaxTotal\/TaxSubtotal\[1\]\/TaxCategory\/TaxExemptionReason/],
    ['<cbc:Name>Posters</cbc:Name>', '<cbc:Name>Posters</cbc:Name><cac:SellersItemIdentification><cbc:ID>P-1</cbc:ID></cac:SellersItemIdentification>', /it holds InvoiceLine\[1\]\/Item\/SellersItemIdentification/],
    ['<cbc:PriceAmount', '<cbc:PriceType>net</cbc:PriceType><cbc:PriceAmount', /it holds InvoiceLine\[1\]\/Price\/PriceType/],
    ['<cbc:InvoicedQuantity', '<cbc:Note>Framed</cbc:Note><cbc:InvoicedQuantity', /it holds InvoiceLine\[1\]\/Note/],
    ['<cbc:DocumentCurrencyCode>', '<cbc:Note>One</cbc:Note><cbc:Note>Another</cbc:Note>\n<cbc:DocumentCurrencyCode>', /it holds Note more than once/],
    ['<cbc:Name>Posters</cbc:Name>', '<cbc:Name>Posters</cbc:Name><cbc:Description>Season posters</cbc:Description>', /line 1's item has both a name and a description/],
    ['unitCode="C62"', 'unitCode="HUR"', /line 1 counts in the unit HUR/],
    ['<cbc:ID>S</cbc:ID>', '<cbc:ID>AE</cbc:ID>', /tax 1 is in VAT category AE, and cella reads S, Z and O/],
    ['<cbc:ID>VAT</cbc:ID>', '<cbc:ID>GST</cbc:ID>', /in the tax scheme GST, and cella reads VAT/],
    ['schemeID="0002"', 'schemeID="0007"', /seller's legal registration is in scheme 0007/],
    ['xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"', 'xmlns="urn:example:invoice"', /its root is in the namespace urn:example:invoice, and only a UBL 2.1 Invoice/],
    ['<cbc:CustomizationID>', '<cbc:UBLVersionID>2.0</cbc:UBLVersionID><cbc:CustomizationID>', /it is UBL 2\.0, and only UBL 2\.1 is read/],
  ]
  for (const [from, to, why] of refused) {
    const changed = xml.replace(from, to)
    assert.notEqual(changed, xml, from)
    assert.throws(() => fromUbl(changed), why)
  }
  // A line's number is its place, the number GOBL gives it, never dropped.
  const renumbered = xml.replace(/(<cac:InvoiceLine>\s*<cbc:ID>)1</, '$142<')
  assert.notEqual(renumbered, xml)
  assert.throws(() => fromUbl(renumbered), /line 1 is numbered 42, and GOBL numbers its lines from 1 in their order/)
  assert.throws(() => fromUbl(xml.replace('<cac:PartyTaxScheme>', '<cac:PartyName><cbc:Name>Lanterne</cbc:Name></cac:PartyName>\n<cac:PartyTaxScheme>')), /seller is named Lanterne apart from its legal name/)
  const dueTwice = toUbl({ ...doc, payment: { terms: { due_dates: [{ date: '2026-08-20', amount: '120.00', percent: '100%' }] } } })
  assert.throws(() => fromUbl(dueTwice.replace('<cac:TaxTotal>', '<cac:PaymentTerms><cbc:PaymentDueDate>2026-09-01</cbc:PaymentDueDate></cac:PaymentTerms>\n<cac:TaxTotal>')), /due 2026-08-20 and its terms say 2026-09-01/)
})
