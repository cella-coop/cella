// Ruche, the Canadian fixture coop, end to end on a database of its own
// beside the seeded Lanterne: migrated under its own app.toml, so its
// jurisdiction record is Canada's, Quebec's and Montréal's, and the
// ledger's feats hold their data, and seeded from its fixture, founded as
// a worker cooperative under Quebec's Cooperatives Act with every default
// of the form taken. Its books post to the Canadian chart, a sale's GST
// and the QST stacked on it each owed in its own account, and a member
// pays a supplier within their mandate's limit, the entry the supplier
// role debited and the bank credited in the Canadian codes, while a
// payment beyond it is refused. A member issues an invoice, a line's GST
// and the QST stacked on it each its own tax, posted to 2200 and 2210,
// and its GST/HST number printed, since a line carries tax, and its QST
// number beside it, since a line carries the QST, an invoice carrying the
// QST refused while the coop holds no QST number; a line
// delivered in Ontario names the HST there, in the GST's account, and
// stacks no QST; a levy Quebec does not stack is refused. The invoice
// maps to GOBL, its GST and its QST each a tax of its own, and back the
// same, and is refused in UBL and over Peppol, which carry one tax a
// line, naming the QST, while its brochures' line alone travels under
// BIS Billing 3.0 as its VAT. A member
// records a supplier's bill taxed alike and another approves it, its GST
// and QST each posted to its own input credit, 1250 and 1260; a worker
// claims a taxi taxed alike, charged to one of the Canadian categories
// its form offers, a French code refused, its QST a levy of its own
// beside the GST,
// which another approves, each tax posted to its own input credit and
// what is owed the worker the whole, while a PST, which Quebec does not
// stack, is refused before the claim; and the return reads each levy apart, month by month, what it collected, what
// is owed back of it and what is owed. The tree's build, Lanterne's,
// refuses to migrate its database, so the tree's shell never serves it: a
// shell serves Ruche once built from its own app.toml. Run by `cella test
// e2e ruche`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import * as transactionApi from '@cella/org-transaction/api'
import * as postedApi from '@cella/org-graft-invoice-transaction/api'
import { pdf, printed } from '@cella/org-invoice/api'
import { coded, fromGobl, fromUbl, message, participant, standard, toGobl, toUbl, Unmapped, Unsendable } from '@cella/org-invoice/models'
import * as billApi from '@cella/org-bill/api'
import * as billTransactionApi from '@cella/org-graft-bill-transaction/api'
import * as expenseApi from '@cella/org-expense/api'
import * as expenseTransactionApi from '@cella/org-graft-expense-transaction/api'
import { single, type Deps } from '@cella/org-db'
import { cella } from './cluster.ts'
import { reader } from './lanterne.ts'

const repo = new URL('../../../../../../', import.meta.url).pathname
const name = `${process.env.PGDATABASE ?? 'cella'}_ruche`
const youssef = 'youssef@ruche.example'
const camille = 'camille@ruche.example'

// Transaction's command, called with one item, answering its write's outcome.
const pay = single(transactionApi.pay)
// An invoice issued and posted to the books in one write, as the shell's
// form issues it where the books are installed.
const issue = single(postedApi.issue)
// A supplier's bill recorded, and approved, which charges it to the books.
const record = single(billApi.record)
const approve = single(billTransactionApi.approve)
// A worker's expense claimed, submitted, and approved, which charges it to
// the books.
const capture = single(expenseApi.capture)
const submit = single(expenseApi.submit)
const decide = single(expenseTransactionApi.approve)

let su: pg.Client
let app: pg.Client
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
// Its load reads as the actor, as the shell's reader does.
const as = (actor: string, label = 'laptop'): Deps => ({ db: reader(app, actor), actor, sign: signer('ruche.example', actor, fixture(actor, label)) })
const reason = (o: { state: string }) => (o as { reason?: string }).reason ?? ''

before(async () => {
  cella(['db', 'reset', '--db', name, '--seed', 'ruche'])
  su = new pg.Client({ database: name })
  await su.connect()
})

after(async () => {
  await app?.end()
  await su.end()
  const drop = new pg.Client()
  await drop.connect()
  await drop.query(`DROP DATABASE IF EXISTS ${drop.escapeIdentifier(name)} WITH (FORCE)`)
  await drop.end()
})

test('Ruche\'s database holds its jurisdiction record, Canada, Quebec and Montréal, and the ledger\'s feats the Canadian codes', async () => {
  assert.deepEqual(await one('SELECT country, subdivision, locality, currency, fiscal_month, fiscal_day, rounding FROM cella.jurisdiction'), {
    country: 'CA',
    subdivision: 'CA-QC',
    locality: 'Montréal',
    currency: 'CAD',
    fiscal_month: 1,
    fiscal_day: 1,
    rounding: 'half-away-from-zero',
  })
  const roles = ['bank', 'supplier', 'customer', 'sales', 'vat-collected', 'vat-deductible', 'capital-unpaid', 'capital-called', 'member-current']
  const { rows } = await su.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), {
    bank: '1010',
    supplier: '2000',
    customer: '1200',
    sales: '4000',
    'vat-collected': '2200',
    'vat-deductible': '1250',
    'capital-unpaid': '3110',
    'capital-called': '1400',
    'member-current': '2500',
  })
  assert.deepEqual(await one(`SELECT account.code('paid-capital') AS code`), { code: '3100' })
  // Each levy in its own accounts: the GST's the VAT's roles, the QST
  // stacked on it its own.
  assert.deepEqual(await all('SELECT levy, kind, code FROM transaction.levies() ORDER BY levy, kind'), [
    { levy: 'qst', kind: 'collected', code: '2210' },
    { levy: 'qst', kind: 'deductible', code: '1260' },
    { levy: 'vat', kind: 'collected', code: '2200' },
    { levy: 'vat', kind: 'deductible', code: '1250' },
  ])
  // Each levy rounded on its own: 200 CAD of GST and 399 CAD of QST on 4 000 CAD.
  assert.deepEqual(await one('SELECT cella.line_vat(400000, 5) AS gst, cella.line_vat(400000, 9.975) AS qst'), { gst: '20000', qst: '39900' })
})

test('Ruche is founded as a worker cooperative, every default of its form taken', async () => {
  assert.deepEqual(await one(`SELECT op, cella.opened(1) ->> 'form' AS form, cella.opened(1) ->> 'motion' AS motion FROM cella.log WHERE n = 1`), {
    op: 'membership-motion:scope:found',
    form: 'worker-coop-qc',
    motion: 'm-2026-001',
  })
  const defaults = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM policy.default WHERE form = 'worker-coop-qc'`)).n
  assert.deepEqual(await all(`SELECT standing, count(*)::int AS n FROM policy.standing('ag', '2026-10-15') GROUP BY standing`), [{ standing: 'taken', n: defaults }])
  assert.deepEqual(await one(`SELECT c.procedure FROM circle.circle c WHERE c.assembly`), { procedure: 'consent' })
})

test('its books post to the Canadian chart: the members\' capital under 3100, a sale\'s GST owed in 2200 and its QST in 2210', async () => {
  assert.deepEqual(
    await all(`SELECT code, holder FROM account.account WHERE parent = account.code('paid-capital') ORDER BY code`),
    [
      { code: '3101', holder: 'camille@ruche.example' },
      { code: '3102', holder: 'youssef@ruche.example' },
      { code: '3103', holder: 'mei@ruche.example' },
    ],
  )
  const balances = await all<{ account: string; balance: string }>(
    `SELECT l.account, sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) AS balance
     FROM transaction.line l GROUP BY l.account ORDER BY l.account`,
  )
  assert.deepEqual(Object.fromEntries(balances.map((b) => [b.account, Number(b.balance)])), {
    '1010': 759900,
    '1200': 0,
    '2000': -60000,
    '2200': -20000,
    '2210': -39900,
    '3101': -100000,
    '3102': -100000,
    '3103': -100000,
    '4000': -400000,
    '6200': 60000,
  })
})

test('a member pays the illustrator within their mandate\'s 2 000 CAD, posted to 2000 and 1010; 2 500 CAD is refused', async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(name)} SET cella.clock = '2026-10-20'`)
  app = new pg.Client({ user: 'cella_app', database: name })
  await app.connect()
  const paid = await pay({ date: '2026-10-20', label: 'Illustrations for the housing coop\'s website', cents: 600_00 }, as(youssef))
  assert.equal(paid.state, 'settled', reason(paid))
  const entry = paid.state === 'settled' ? paid.value.entry : ''
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY n', [entry]),
    [{ account: '2000', side: 'debit', cents: '60000' }, { account: '1010', side: 'credit', cents: '60000' }],
  )
  const before = await head()
  const beyond = await pay({ date: '2026-10-20', label: 'A year of illustrations', cents: 2500_00 }, as(youssef))
  assert.equal(beyond.state, 'refused')
  assert.match(reason(beyond), /the actor holds no mandate for pay-supplier up to 2500\.00 CAD/)
  assert.equal(await head(), before)
})

test('a member issues an invoice, its GST posted to 2200 and the QST stacked on it to 2210, printing the GST/HST and QST numbers, and a line delivered in Ontario names the HST there', async () => {
  const sold = {
    series: 'A-2026',
    bill_to: 'Coopérative d\'habitation du Plateau',
    bill_address: '1200 avenue du Mont-Royal Est\nMontréal (Québec) H2J 1Y1',
    label: 'Website and printed brochures',
    lines: [
      { description: 'Website build', quantity: '1', unit_price: 4000_00, vat_thousandths: 5_000 },
      { description: 'Brochures for the Ottawa office', quantity: '2', unit_price: 150_00, vat_thousandths: 13_000 },
    ],
    stacked: [{ line: 1, levy: 'qst', thousandths: 9_975 }],
  }
  // A levy Quebec does not stack is refused before a number is spent.
  const before = await head()
  const stray = await issue({ ...sold, stacked: [{ line: 1, levy: 'pst', thousandths: 7_000 }] }, as(youssef))
  assert.equal(stray.state, 'refused')
  assert.match(reason(stray), /the jurisdiction stacks no levy pst on its VAT/)
  assert.equal(await head(), before)
  // An invoice carrying the QST is refused while the coop's particulars
  // hold no QST number, naming the particular that fixes it. The test
  // clears it under the notary, and puts it back, as no motion would.
  const qst = async (value: string | null) => {
    await su.query(`SET session_replication_role = replica`)
    await su.query(`UPDATE circle.particulars SET qst = $1 WHERE revoked IS NULL`, [value])
    await su.query(`SET session_replication_role = DEFAULT`)
  }
  await qst(null)
  try {
    const unnumbered = await issue(sold, as(youssef))
    assert.equal(unnumbered.state, 'refused')
    assert.match(reason(unnumbered), /the seller's QST number \(particulars_qst\), as a line carries QST/)
    assert.doesNotMatch(reason(unnumbered), /particulars_vat/)
    assert.equal(await head(), before)
  } finally {
    await qst('0000000000 TQ0001')
  }
  const out = await issue(sold, as(youssef))
  assert.equal(out.state, 'settled', reason(out))
  const made = out.state === 'settled' ? out.value : null
  // 200 CAD of GST and 399 CAD of QST on the website, 39 CAD of HST on
  // 300 CAD of brochures.
  assert.deepEqual({ invoice: made?.invoice, currency: made?.currency, net: made?.net, vat: made?.vat, total: made?.total }, {
    invoice: 'A-2026-0001', currency: 'CAD', net: 4300_00, vat: 638_00, total: 4938_00,
  })
  assert.deepEqual(
    await all(`SELECT n, invoice.percent(vat_rate)::text AS rate FROM invoice.line WHERE invoice = 'A-2026-0001' ORDER BY n`),
    [{ n: 1, rate: '5.00' }, { n: 2, rate: '13.00' }],
  )
  assert.deepEqual(await all(`SELECT n, levy, invoice.percent(rate)::text AS rate FROM invoice.stacked WHERE invoice = 'A-2026-0001' ORDER BY n`), [
    { n: 1, levy: 'qst', rate: '9.975' },
  ])
  assert.deepEqual(await all(`SELECT levy, rate::text AS rate, base, tax FROM invoice.taxed WHERE invoice = 'A-2026-0001' ORDER BY levy, rate`), [
    { levy: 'qst', rate: '9.975', base: '400000', tax: '39900' },
    { levy: 'vat', rate: '13.00', base: '30000', tax: '3900' },
    { levy: 'vat', rate: '5.00', base: '400000', tax: '20000' },
  ])
  assert.deepEqual(await one(`SELECT seller ->> 'vat' AS vat, seller ->> 'qst' AS qst FROM invoice.invoice WHERE id = 'A-2026-0001'`), {
    vat: '000000000 RT0001',
    qst: '0000000000 TQ0001',
  })
  // Its PDF prints the QST registration number beside the GST/HST number.
  const [paper] = await printed(reader(app, youssef), ['A-2026-0001'])
  const text = new TextDecoder('windows-1252').decode(pdf(paper))
  assert.match(text, /GST\/HST registration number 000000000 RT0001/)
  assert.match(text, /QST registration number 0000000000 TQ0001/)
  assert.doesNotMatch(text, /EU VAT number/)
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY account', [made?.entry]),
    [
      { account: '1200', side: 'debit', cents: '493800' },
      { account: '2200', side: 'credit', cents: '23900' },
      { account: '2210', side: 'credit', cents: '39900' },
      { account: '4000', side: 'credit', cents: '430000' },
    ],
  )
})

test('a Canadian invoice is e-invoiced through GOBL, each levy its own tax, and travels over Peppol only where each line bears one tax', async () => {
  const [p] = await printed(reader(app, youssef), ['A-2026-0001'])
  const s = standard(p)
  const quebec = coded('CA-QC')
  const doc = toGobl(s, 'CA', undefined, quebec)
  // Canada's business number has no prefix, the GST, the HST and the QST
  // are each their own category, as GOBL's Canadian regime names them, the
  // brochures' 13% the HST of Ontario, where they are delivered, and the
  // QST a provincial sales tax, and the QST number is the seller's identity.
  assert.deepEqual(doc.supplier.tax_id, { country: 'CA', code: '000000000RT0001' })
  assert.deepEqual(doc.supplier.identities, [{ type: 'QST', code: '0000000000TQ0001' }])
  assert.deepEqual(doc.lines.map((l) => l.taxes), [
    [{ cat: 'GST', percent: '5%' }, { cat: 'PST', percent: '9.975%' }],
    [{ cat: 'HST', percent: '13%' }],
  ])
  assert.deepEqual(doc.totals.taxes, {
    categories: [
      { code: 'GST', rates: [{ base: '4000.00', percent: '5%', amount: '200.00' }], amount: '200.00' },
      { code: 'HST', rates: [{ base: '300.00', percent: '13%', amount: '39.00' }], amount: '39.00' },
      { code: 'PST', rates: [{ base: '4000.00', percent: '9.975%', amount: '399.00' }], amount: '399.00' },
    ],
    sum: '638.00',
  })
  assert.equal(doc.totals.tax, '638.00')
  assert.equal(doc.totals.payable, '4938.00')
  assert.deepEqual(fromGobl(doc, 'half-away-from-zero', 'CA', quebec), s, 'it round-trips through GOBL')
  // A line's GST and HST are each judged by the levy whose rate it bears:
  // the brochures' HST labelled GST, the website's GST labelled HST and a
  // line bearing both are refused, naming the line and its rate.
  const [website, shipped] = doc.lines
  const relabelled = (n: number, taxes: NonNullable<typeof website.taxes>) => ({ ...doc, lines: doc.lines.map((l, i) => (i === n ? { ...l, taxes } : l)) })
  assert.throws(() => fromGobl(relabelled(1, [{ cat: 'GST', percent: '13%' }]), 'half-away-from-zero', 'CA', quebec), (e) => e instanceof Unmapped && /line 2 carries its VAT at 13% as GST, and a line at that rate bears the HST/.test(e.message))
  assert.throws(() => fromGobl(relabelled(0, [{ cat: 'HST', percent: '5%' }, website.taxes![1]]), 'half-away-from-zero', 'CA', quebec), (e) => e instanceof Unmapped && /line 1 carries its VAT at 5% as HST, and a line at that rate bears the GST/.test(e.message))
  assert.throws(() => fromGobl(relabelled(1, [...shipped.taxes!, { cat: 'GST', percent: '5%' }]), 'half-away-from-zero', 'CA', quebec), (e) => e instanceof Unmapped && /line 2 bears both the HST and the GST/.test(e.message))
  // What its levies say is judged against its lines, never set aside.
  const [gst, hst, qst] = doc.totals.taxes?.categories ?? []
  const off = { ...doc, totals: { ...doc.totals, taxes: { categories: [gst, hst, { ...qst, amount: '398.00' }], sum: '638.00' } } }
  assert.throws(() => fromGobl(off, 'half-away-from-zero', 'CA', quebec), /its QST category's amount, 398\.00, is not its lines', 399\.00/)
  const unlisted = { ...doc, totals: { ...doc.totals, taxes: { categories: [gst, hst], sum: '638.00' } } }
  assert.throws(() => fromGobl(unlisted, 'half-away-from-zero', 'CA', quebec), /its lines carry the QST, and it lists no QST by rate/)
  const merged = { ...doc, totals: { ...doc.totals, taxes: { categories: [{ ...gst, rates: [...gst.rates, ...hst.rates], amount: '239.00' }, qst], sum: '638.00' } } }
  assert.throws(() => fromGobl(merged, 'half-away-from-zero', 'CA', quebec), /its GST category's amount, 239\.00, is not its lines', 200\.00/)
  const short = { ...doc, totals: { ...doc.totals, tax: '239.00' } }
  assert.throws(() => fromGobl(short, 'half-away-from-zero', 'CA', quebec), /its tax, 239\.00, is not its lines' VAT and the levies stacked on it each rounded alone, 638\.00/)
  // Read in a jurisdiction that stacks no QST, the PST is no tax it keeps.
  assert.throws(() => fromGobl(doc, 'half-away-from-zero', 'CA', coded('CA')), (e) => e instanceof Unmapped && /line 1 carries a tax, PST at 9\.975%, the invoice keeps no field for/.test(e.message))
  // A levy stacked on a line is counted in the invoice's tax: a line bearing
  // the QST alone, its invoice naming no tax and its totals its sum, is
  // refused, never read as untaxed, and a standard naming no tax whose line
  // bears the QST is never written.
  const [paints] = doc.lines
  const { tax: _tax, taxes: _taxes, ...net } = doc.totals
  const { payment: _payment, ...unpaid } = doc
  const qstOnly = { ...unpaid, lines: [{ ...paints, taxes: [{ cat: 'PST', percent: '9.975%' }] }], totals: { ...net, sum: paints.sum, total: paints.sum, total_with_tax: paints.sum, payable: paints.sum } }
  assert.throws(() => fromGobl(qstOnly, 'half-away-from-zero', 'CA', quebec), (e) => e instanceof Unmapped && /line 1 carries the QST, and the invoice names no tax/.test(e.message))
  const [painted] = s.lines
  const { levied: _levied, ...unlevied } = s
  const untaxed = { ...unlevied, lines: [painted], taxed: [], net: painted.amount, vat: null, total: painted.amount }
  assert.throws(() => toGobl(untaxed, 'CA', undefined, quebec), (e) => e instanceof Unmapped && /line 1 bears qst, and the invoice names no tax/.test(e.message))
  // UBL carries one tax a line, so a line bearing the QST travels as GOBL,
  // never in UBL nor over Peppol.
  assert.throws(() => toUbl(s, 'CA', undefined, quebec), (e) => e instanceof Unmapped && /line 1 bears the QST beside its VAT, and UBL, as EN 16931 lays it out, carries one tax a line/.test(e.message))
  const from = participant('0088:0000000000017')
  const to = participant('0088:0000000000024')
  assert.throws(
    () => message(s, from, to, 'CA'),
    (e) => e instanceof Unsendable && /line 1 bears the qst beside its VAT/i.test(e.message) && e.fix === 'Send it without a Peppol address, and deliver its GOBL another way.',
  )
  // A line bearing the GST or the HST alone travels as its VAT, under BIS
  // Billing 3.0, the seller's business number prefixed with CA, and reads
  // back the same invoice.
  const [, brochures] = s.lines
  const { levied: _, ...rest } = s
  const { qst: __, ...seller } = s.seller
  const ontario = { ...rest, lines: [brochures], taxed: [{ rate: '13', base: 300_00, tax: 39_00 }], net: 300_00, vat: 39_00, total: 339_00, seller }
  const m = message(ontario, from, to, 'CA')
  assert.equal(m.profile, 'bis')
  assert.match(m.payload, /<cbc:CompanyID>CA000000000RT0001<\/cbc:CompanyID>\s*<cac:TaxScheme>\s*<cbc:ID>VAT<\/cbc:ID>/)
  assert.match(m.payload, /<cbc:Percent>13<\/cbc:Percent>/)
  assert.deepEqual(fromUbl(toUbl(ontario, 'CA', undefined, quebec), 'half-away-from-zero', 'CA'), ontario, 'it round-trips through UBL')
})

test('a member records a printer\'s bill, its GST and the QST stacked on it, and another approves it, each tax posted to its own input credit', async () => {
  const recorded = await record({
    supplier: 'Imprimerie du Mile End',
    reference: 'IME-2026-0412',
    issued: '2026-10-20',
    label: 'Brochures printed for the housing coop',
    category: '6200',
    lines: [{ description: 'Brochures, 500 copies', quantity: '1', unit_price: 1000_00, vat_thousandths: 5_000 }],
    stacked: [{ line: 1, levy: 'qst', thousandths: 9_975 }],
  }, as(youssef))
  assert.equal(recorded.state, 'settled', reason(recorded))
  const bill = recorded.state === 'settled' ? recorded.value : null
  // 50 CAD of GST and 99.75 CAD of QST on 1 000 CAD.
  assert.deepEqual({ net: bill?.net, vat: bill?.vat, total: bill?.total }, { net: 1000_00, vat: 149_75, total: 1149_75 })
  const approved = await approve({ bill: bill?.bill ?? '' }, as(camille))
  assert.equal(approved.state, 'settled', reason(approved))
  const entry = (await one<{ entry: string }>(`SELECT entry FROM bill_transaction.posting WHERE bill = $1 AND event = 'charge'`, [bill?.bill])).entry
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY account', [entry]),
    [
      { account: '1250', side: 'debit', cents: '5000' },
      { account: '1260', side: 'debit', cents: '9975' },
      { account: '2000', side: 'credit', cents: '114975' },
      { account: '6200', side: 'debit', cents: '100000' },
    ],
  )
})

test('a worker claims a taxi, its GST and the QST beside it each a levy of its own, and another approves it, each tax posted to its own input credit', async () => {
  const offered = await expenseApi.slice.collections!.expenses!.about!(su)
  assert.deepEqual(
    (offered as { categories: { code: string }[] }).categories.map((c) => c.code),
    ['6200', '6210', '6300', '6400', '6410'],
    'the form offers Canada\'s categories and no French code',
  )
  const french = await capture({
    member: youssef, day: '2026-10-20', label: 'Taxi to the printer', category: '6251', net: 40_00, vat: 2_00, receipt: null,
  }, as(youssef))
  assert.match(reason(french), /^the jurisdiction charges no expense to 6251\. Name one of its categories: 6200 Travel, 6210 Meals and entertainment, /)
  const pst = await capture({
    member: youssef, day: '2026-10-20', label: 'Taxi to the printer', category: '6200', net: 40_00, vat: 2_00,
    levies: [{ levy: 'pst', cents: 2_80 }], receipt: null,
  }, as(youssef))
  assert.match(reason(pst), /^the jurisdiction stacks no levy pst on its VAT\. Name only qst/)
  const claimed = await capture({
    member: youssef, day: '2026-10-20', label: 'Taxi to the printer', category: '6200', net: 40_00, vat: 2_00,
    levies: [{ levy: 'qst', cents: 3_99 }], receipt: null,
  }, as(youssef))
  assert.equal(claimed.state, 'settled', reason(claimed))
  const made = claimed.state === 'settled' ? claimed.value : null
  // 2 CAD of GST and 3.99 CAD of QST on 40 CAD, each as the receipt prints it.
  assert.deepEqual({ levies: made?.levies, amount: made?.amount }, { levies: [{ levy: 'qst', cents: 399 }], amount: 45_99 })
  const submitted = await submit({ expense: made?.expense ?? '' }, as(youssef))
  assert.equal(submitted.state, 'settled', reason(submitted))
  const approved = await decide({ expense: made?.expense ?? '' }, as(camille))
  assert.equal(approved.state, 'settled', reason(approved))
  assert.equal((await expenseApi.expense(su, [made?.expense ?? '']))[0]?.named, 'Travel', 'its page names its category as Canada\'s data labels it')
  const entry = (await one<{ entry: string }>(`SELECT entry FROM expense_transaction.posting WHERE expense = $1 AND event = 'charge'`, [made?.expense])).entry
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY account', [entry]),
    [
      { account: '1250', side: 'debit', cents: '200' },
      { account: '1260', side: 'debit', cents: '399' },
      { account: '2100', side: 'credit', cents: '4599' },
      { account: '6200', side: 'debit', cents: '4000' },
    ],
  )
})

test('the return reads each levy apart, by month: what it collected, what is owed back of it and what is owed', async () => {
  assert.deepEqual(await all('SELECT month, levy, collected, deductible, owed FROM transaction.taxes ORDER BY month, levy'), [
    { month: '2026-09', levy: 'qst', collected: '39900', deductible: '0', owed: '39900' },
    { month: '2026-09', levy: 'vat', collected: '20000', deductible: '0', owed: '20000' },
    { month: '2026-10', levy: 'qst', collected: '39900', deductible: '10374', owed: '29526' },
    { month: '2026-10', levy: 'vat', collected: '23900', deductible: '5200', owed: '18700' },
  ])
})

test('the tree\'s build, Lanterne\'s, refuses to migrate Ruche\'s database, so its shell, which migrates first, never serves it', async () => {
  const run = spawnSync(process.execPath, [`${repo}tools/migrate.mjs`], { env: { ...process.env, PGDATABASE: name }, encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database holds another jurisdiction \(CA CA-QC Montréal CAD 1 1 half-away-from-zero\) than the build names \(FR EUR 1 1 half-away-from-zero\)/)
  assert.deepEqual(await one('SELECT country FROM cella.jurisdiction'), { country: 'CA' })
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})
