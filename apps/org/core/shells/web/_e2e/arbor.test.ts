// Arbor, the US fixture coop, end to end on a database of its own beside
// the seeded Lanterne: migrated under its own app.toml, so its
// jurisdiction record is the United States', California's and
// Oakland's, and the ledger's feats hold their data, and seeded from its
// fixture, founded as a worker cooperative corporation under California's
// Cooperative Corporation Law with every default of the form taken. Its
// books post to the US chart with no VAT on a line, and a member pays a
// supplier within their mandate's limit, the entry the supplier role
// debited and the bank credited in the US codes, while a payment beyond
// it is refused. Account's data for California gives the ceiling the law
// sets on what the capital earns. A member issues invoices taxed at their
// destination, the rate read from a stand-in for California's tax
// agency's rate service, Oakland's 10.75 % and unincorporated San Mateo
// County's 9.375 % to the thousandth, the tax posted to sales tax payable;
// one naming no destination charges none, and one the service places
// with low confidence is refused. The tree's build, Lanterne's, refuses
// to migrate its database, so the tree's shell never serves it: a shell
// serves Arbor once built from its own app.toml. Run by `cella test e2e
// arbor`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import * as transactionApi from '@cella/org-transaction/api'
import * as postedApi from '@cella/org-graft-invoice-transaction/api'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { single, type Deps } from '@cella/org-db'
import { cella } from './cluster.ts'

const repo = new URL('../../../../../../', import.meta.url).pathname
const name = `${process.env.PGDATABASE ?? 'cella'}_arbor`
const mateo = 'mateo@arbor.example'

// Transaction's command, called with one item, answering its write's outcome.
const pay = single(transactionApi.pay)
// An invoice issued and posted to the books in one write, as the shell's
// form issues it where the books are installed.
const issue = single(postedApi.issue)

// A stand-in for California's tax agency's rate service, answering as it
// does by the street it is asked, at noon in California on the day the
// scope's clock is fixed to, which its `Date` header names and the driver
// reads the rate for; the invoice feat's driver reads it by
// `CELLA_CDTFA_URL`, so no suite asks the agency itself.
const rated = (rate: string, jurisdiction: string, tac: string, confidence = 'High') =>
  `{"taxRateInfo":[{"rate":${rate},"jurisdiction":"${jurisdiction}","tac":"${tac}"}],"geocodeInfo":{"matchCodes":["Good"],"confidence":"${confidence}"}}`
const answers: Record<string, string> = {
  '1418 Linden Street': rated('0.1075', 'OAKLAND', '01060D100000'),
  '200 Coast Road': rated('0.09375', 'UNINCORPORATED AREA-SAN MATEO', '419989420000'),
  'Nowhere': rated('0.09375', 'UNINCORPORATED AREA-SAN MATEO', '419989420000', 'Low'),
}
let agency: Server

let su: pg.Client
let app: pg.Client
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const as = (actor: string, label = 'laptop'): Deps => ({ db: app, actor, sign: signer('arbor.example', actor, fixture(actor, label)) })
const reason = (o: { state: string }) => (o as { reason?: string }).reason ?? ''

before(async () => {
  cella(['db', 'reset', '--db', name, '--seed', 'arbor'])
  agency = createServer((req, res) => {
    const answer = answers[new URL(req.url ?? '/', 'http://agency').searchParams.get('address') ?? '']
    res.writeHead(200, { 'content-type': 'application/json', date: 'Tue, 20 Oct 2026 19:00:00 GMT' }).end(answer ?? '{"taxRateInfo":[],"geocodeInfo":{"confidence":"High"}}')
  })
  await new Promise<void>((done) => agency.listen(0, '127.0.0.1', done))
  process.env.CELLA_CDTFA_URL = `http://127.0.0.1:${(agency.address() as AddressInfo).port}`
  su = new pg.Client({ database: name })
  await su.connect()
})

after(async () => {
  agency?.close()
  await app?.end()
  await su.end()
  const drop = new pg.Client()
  await drop.connect()
  await drop.query(`DROP DATABASE IF EXISTS ${drop.escapeIdentifier(name)} WITH (FORCE)`)
  await drop.end()
})

test('Arbor\'s database holds its jurisdiction record, the United States, California and Oakland, and the ledger\'s feats the US codes', async () => {
  assert.deepEqual(await one('SELECT country, subdivision, locality, currency, fiscal_month, fiscal_day, rounding FROM cella.jurisdiction'), {
    country: 'US',
    subdivision: 'US-CA',
    locality: 'Oakland',
    currency: 'USD',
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
  // The United States levies no VAT: a line's rate is 0 %, and its VAT
  // nothing.
  assert.deepEqual(await one('SELECT cella.line_vat(1250, 0) AS vat'), { vat: '0' })
})

test('Arbor is founded as a worker cooperative corporation, every default of its form taken', async () => {
  assert.deepEqual(await one(`SELECT op, cella.opened(1) ->> 'form' AS form, cella.opened(1) ->> 'motion' AS motion FROM cella.log WHERE n = 1`), {
    op: 'membership-motion:scope:found',
    form: 'worker-coop-ca',
    motion: 'm-2026-001',
  })
  const defaults = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM policy.default WHERE form = 'worker-coop-ca'`)).n
  assert.deepEqual(await all(`SELECT standing, count(*)::int AS n FROM policy.standing('ag', '2026-10-15') GROUP BY standing`), [{ standing: 'taken', n: defaults }])
  assert.deepEqual(await one(`SELECT c.procedure FROM circle.circle c WHERE c.assembly`), { procedure: 'consent' })
})

test('its books post to the US chart: the members\' capital under 3100, a sale with no VAT', async () => {
  assert.deepEqual(
    await all(`SELECT code, holder FROM account.account WHERE parent = account.code('paid-capital') ORDER BY code`),
    [
      { code: '3101', holder: 'dana@arbor.example' },
      { code: '3102', holder: 'mateo@arbor.example' },
      { code: '3103', holder: 'keiko@arbor.example' },
    ],
  )
  const balances = await all<{ account: string; balance: string }>(
    `SELECT l.account, sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) AS balance
     FROM transaction.line l GROUP BY l.account ORDER BY l.account`,
  )
  assert.deepEqual(Object.fromEntries(balances.map((b) => [b.account, Number(b.balance)])), {
    '1010': 700000,
    '1200': 0,
    '2000': -60000,
    '3101': -100000,
    '3102': -100000,
    '3103': -100000,
    '4000': -400000,
    '6200': 60000,
  })
})

test('a member pays the illustrator within their mandate\'s 2 000 USD, posted to 2000 and 1010; 2 500 USD is refused', async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(name)} SET cella.clock = '2026-10-20'`)
  app = new pg.Client({ user: 'cella_app', database: name })
  await app.connect()
  const paid = await pay({ date: '2026-10-20', label: 'Illustrations for the land trust\'s website', cents: 600_00 }, as(mateo))
  assert.equal(paid.state, 'settled', reason(paid))
  const entry = paid.state === 'settled' ? paid.value.entry : ''
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY n', [entry]),
    [{ account: '2000', side: 'debit', cents: '60000' }, { account: '1010', side: 'credit', cents: '60000' }],
  )
  assert.deepEqual(
    await one(`SELECT coalesce(sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)::int AS owed FROM transaction.line l WHERE l.account = '2000'`),
    { owed: 0 },
  )
  const before = await head()
  const beyond = await pay({ date: '2026-10-20', label: 'A year of illustrations', cents: 2500_00 }, as(mateo))
  assert.equal(beyond.state, 'refused')
  assert.match(reason(beyond), /the actor holds no mandate for pay-supplier up to 2500\.00 USD/)
  assert.equal(await head(), before)
})

test('a member issues an invoice taxed at its destination, Oakland\'s 10.75 % on the line it names, posted to sales tax payable, 2200', async () => {
  const sold = {
    series: 'A-2026',
    bill_to: 'Fruitvale Land Trust',
    bill_address: '3301 East 12th Street\nOakland, CA 94601',
    label: 'Website and printed brochures',
    lines: [
      { description: 'Printed brochures', quantity: '2', unit_price: 150_00, vat_rate: 0 },
      { description: 'Website build', quantity: '1', unit_price: 4000_00, vat_rate: 0 },
    ],
    destination: { street: '1418 Linden Street', city: 'Oakland', zip: '94607', taxed: [1] },
  }
  const out = await issue(sold, as(mateo))
  assert.equal(out.state, 'settled', reason(out))
  const made = out.state === 'settled' ? out.value : null
  // 300 USD of brochures at 10.75 % is 32.25 USD; the website untaxed.
  assert.deepEqual({ invoice: made?.invoice, currency: made?.currency, net: made?.net, vat: made?.vat, total: made?.total }, {
    invoice: 'A-2026-0001', currency: 'USD', net: 4300_00, vat: 32_25, total: 4332_25,
  })
  assert.deepEqual(
    await all(`SELECT n, invoice.percent(vat_rate)::text AS rate FROM invoice.line WHERE invoice = 'A-2026-0001' ORDER BY n`),
    [{ n: 1, rate: '10.75' }, { n: 2, rate: '0.00' }],
  )
  assert.deepEqual(
    await one(`SELECT service, jurisdiction, code, invoice.percent(rate)::text AS rate, to_char(day, 'YYYY-MM-DD') AS day FROM invoice.rated WHERE invoice = 'A-2026-0001'`),
    { service: 'cdtfa', jurisdiction: 'OAKLAND', code: '01060D100000', rate: '10.75', day: '2026-10-20' },
  )
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY account', [made?.entry]),
    [
      { account: '1200', side: 'debit', cents: '433225' },
      { account: '2200', side: 'credit', cents: '3225' },
      { account: '4000', side: 'credit', cents: '430000' },
    ],
  )
})

test('a sale in unincorporated San Mateo County is taxed at 9.375 %, to the thousandth; one naming no destination charges none; one placed with low confidence is refused', async () => {
  const sign = {
    series: 'A-2026', bill_to: 'Coastside Housing Coop', bill_address: '200 Coast Road\nHalf Moon Bay, CA 94019', label: 'Printed signs',
    lines: [{ description: 'Printed signs', quantity: '1', unit_price: 80_00, vat_rate: 0 }],
  }
  const coast = await issue({ ...sign, destination: { street: '200 Coast Road', city: 'Half Moon Bay', zip: '94019' } }, as(mateo))
  assert.equal(coast.state, 'settled', reason(coast))
  assert.deepEqual(coast.state === 'settled' ? [coast.value.net, coast.value.vat, coast.value.total] : [], [80_00, 7_50, 87_50])
  assert.deepEqual(await one(`SELECT invoice.percent(rate)::text AS rate FROM invoice.rated WHERE invoice = 'A-2026-0002'`), { rate: '9.375' })
  const care = await issue({ ...sign, label: 'Website care, a month', lines: [{ description: 'Website care', quantity: '1', unit_price: 500_00, vat_rate: 0 }] }, as(mateo))
  assert.equal(care.state, 'settled', reason(care))
  assert.deepEqual(care.state === 'settled' ? [care.value.net, care.value.vat, care.value.total] : [], [500_00, null, 500_00])
  assert.deepEqual(await one(`SELECT count(*)::int AS n FROM invoice.rated WHERE invoice = 'A-2026-0003'`), { n: 0 })
  const before = await head()
  const nowhere = await issue({ ...sign, destination: { street: 'Nowhere', city: 'Half Moon Bay', zip: '94019' } }, as(mateo))
  assert.equal(nowhere.state, 'refused')
  assert.match(reason(nowhere), /places this address only with low confidence/)
  assert.equal(await head(), before)
})

test('the tree\'s build, Lanterne\'s, refuses to migrate Arbor\'s database, so its shell, which migrates first, never serves it', async () => {
  const run = spawnSync(process.execPath, [`${repo}tools/migrate.mjs`], { env: { ...process.env, PGDATABASE: name }, encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database holds another jurisdiction \(US US-CA Oakland USD 1 1 half-away-from-zero\) than the build names \(FR EUR 1 1 half-away-from-zero\)/)
  assert.deepEqual(await one('SELECT country FROM cella.jurisdiction'), { country: 'US' })
})

test('account\'s data for California gives the ceiling its law sets on what the capital earns, 15 %, with no year missing', async () => {
  const { ceiling, missing } = await one<{ ceiling: string | null; missing: number | null }>('SELECT ceiling, missing FROM account.ceiling(2027)')
  assert.equal(Number(ceiling), 15)
  assert.equal(missing, null)
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})
