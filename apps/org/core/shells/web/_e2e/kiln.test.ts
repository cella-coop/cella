// Kiln, the UK fixture coop, end to end on a database of its own beside
// the seeded Lanterne: migrated under its own app.toml, so its
// jurisdiction record is the UK's and the ledger's feats hold the UK's
// data, and seeded from its fixture, founded as Great Britain's
// co-operative society with every default of the form taken. Its books
// post to the UK's nominal ledger in pounds, its VAT rounds to the penny
// half away from zero, and a member pays a supplier within the rules'
// limit, the entry the supplier role debited and the bank credited in the
// UK's codes, while a payment beyond it is refused. The tree's build,
// Lanterne's, refuses to migrate its database, so the tree's shell never
// serves it: a shell serves Kiln once built from its own app.toml. Its
// first quarter's VAT return reads from its books and files through the
// Making Tax Digital driver to a server standing in for HMRC; a member
// posts its clearing to vat-due and the second quarter's sale and
// purchase, and the second quarter's return, reading only those, files in
// turn while the first reads as it was filed. Its
// accounts for the quarter are drawn from its books and written as iXBRL.
// Run by `cella test e2e kiln`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import * as transactionApi from '@cella/org-transaction/api'
import { single, type Deps } from '@cella/org-db'
import { cella } from './cluster.ts'

const repo = new URL('../../../../../../', import.meta.url).pathname
const name = `${process.env.PGDATABASE ?? 'cella'}_kiln`
const tom = 'tom@kiln.example'

// Transaction's commands, each called with one item, answering its write's outcome.
const pay = single(transactionApi.pay)
const post = single(transactionApi.post)

let su: pg.Client
let app: pg.Client
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const as = (actor: string, label = 'laptop'): Deps => ({ db: app, actor, sign: signer('kiln.example', actor, fixture(actor, label)) })
const reason = (o: { state: string }) => (o as { reason?: string }).reason ?? ''

before(async () => {
  cella(['db', 'reset', '--db', name, '--seed', 'kiln'])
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

test('Kiln\'s database holds the UK\'s jurisdiction record, and the ledger\'s feats the UK\'s codes', async () => {
  assert.deepEqual(await one('SELECT country, subdivision, currency, fiscal_month, fiscal_day, rounding FROM cella.jurisdiction'), {
    country: 'GB',
    subdivision: null,
    currency: 'GBP',
    fiscal_month: 1,
    fiscal_day: 1,
    rounding: 'half-away-from-zero',
  })
  const roles = ['bank', 'supplier', 'customer', 'sales', 'vat-collected', 'vat-deductible', 'capital', 'capital-unpaid', 'capital-called', 'member-current']
  const { rows } = await su.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), {
    bank: '1200',
    supplier: '2100',
    customer: '1100',
    sales: '4000',
    'vat-collected': '2200',
    'vat-deductible': '2201',
    capital: '30',
    'capital-unpaid': '3010',
    'capital-called': '1150',
    'member-current': '1170',
  })
  assert.deepEqual(await one(`SELECT account.code('paid-capital') AS code`), { code: '3000' })
  // A line's VAT at the UK's reduced 5 % rounds half a penny away from
  // zero: 12.50 GBP of a line is 0.625 GBP of VAT, 0.63 GBP.
  assert.deepEqual(await one('SELECT cella.line_vat(1250, 5) AS vat'), { vat: '63' })
})

test('Kiln is founded as a co-operative society, every default of its form taken, the cap on withdrawable shares the Act\'s', async () => {
  assert.deepEqual(await one(`SELECT op, cella.opened(1) ->> 'form' AS form, cella.opened(1) ->> 'motion' AS motion FROM cella.log WHERE n = 1`), {
    op: 'membership-motion:scope:found',
    form: 'society-gb',
    motion: 'm-2026-001',
  })
  const defaults = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM policy.default WHERE form = 'society-gb'`)).n
  assert.deepEqual(await all(`SELECT standing, count(*)::int AS n FROM policy.standing('ag', '2026-10-15') GROUP BY standing`), [{ standing: 'taken', n: defaults }])
  assert.deepEqual(await one(`SELECT c.name, c.procedure FROM circle.circle c WHERE c.assembly`), { name: 'General meeting', procedure: 'consent' })
  assert.deepEqual(
    await one(`SELECT v.type, v.value, v.currency FROM policy.value v JOIN policy.policy p ON p.id = v.policy WHERE p.takes = 'society-gb:share-cap' AND v.name = 'share_cap'`),
    { type: 'amount', value: 10000000, currency: 'GBP' },
  )
})

test('its books post to the UK\'s nominal ledger: the members\' shares under share capital, a sale at 20 % VAT', async () => {
  assert.deepEqual(
    await all(`SELECT code, holder FROM account.account WHERE parent = account.code('paid-capital') ORDER BY code`),
    [
      { code: '300001', holder: 'rosa@kiln.example' },
      { code: '300002', holder: 'tom@kiln.example' },
      { code: '300003', holder: 'priya@kiln.example' },
    ],
  )
  const balances = await all<{ account: string; balance: string }>(
    `SELECT l.account, sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) AS balance
     FROM transaction.line l GROUP BY l.account ORDER BY l.account`,
  )
  assert.deepEqual(Object.fromEntries(balances.map((b) => [b.account, Number(b.balance)])), {
    '1100': 0,
    '1200': 270000,
    '2100': -60000,
    '2200': -20000,
    '2201': 10000,
    '300001': -50000,
    '300002': -50000,
    '300003': -50000,
    '4000': -100000,
    '5000': 50000,
  })
  assert.deepEqual(await all(`SELECT DISTINCT currency FROM transaction.entry`), [{ currency: 'GBP' }])
})

test('a member pays the clay merchant within the rules\' 2 000 GBP, posted to 2100 and 1200; 2 500 GBP is refused', async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(name)} SET cella.clock = '2026-10-20'`)
  app = new pg.Client({ user: 'cella_app', database: name })
  await app.connect()
  const paid = await pay({ date: '2026-10-20', label: 'Stoneware clay and glazes', cents: 600_00 }, as(tom))
  assert.equal(paid.state, 'settled', reason(paid))
  const entry = paid.state === 'settled' ? paid.value.entry : ''
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY n', [entry]),
    [{ account: '2100', side: 'debit', cents: '60000' }, { account: '1200', side: 'credit', cents: '60000' }],
  )
  assert.deepEqual(
    await one(`SELECT coalesce(sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)::int AS owed FROM transaction.line l WHERE l.account = '2100'`),
    { owed: 0 },
  )
  const before = await head()
  const beyond = await pay({ date: '2026-10-20', label: 'A year of clay', cents: 2500_00 }, as(tom))
  assert.equal(beyond.state, 'refused')
  assert.match(reason(beyond), /the actor holds no mandate for pay-supplier up to 2500\.00 GBP/)
  assert.equal(await head(), before)
})

// A server standing in for HMRC on the loopback, holding one quarter open
// and taking its return, answering each body it took.
async function standIn(obligation: { periodKey: string; start: string; end: string; due: string }, formBundleNumber: string) {
  const bodies: unknown[] = []
  const hmrc = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      res.writeHead(req.method === 'POST' ? 201 : 200, { 'content-type': 'application/json' })
      if (req.method === 'POST') {
        bodies.push(JSON.parse(body))
        res.end(JSON.stringify({ processingDate: '2026-12-02T09:00:00.000Z', formBundleNumber, paymentIndicator: 'BANK' }))
      } else {
        res.end(JSON.stringify({ obligations: [{ ...obligation, status: 'O' }] }))
      }
    })
  })
  await new Promise<void>((done) => hmrc.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${(hmrc.address() as AddressInfo).port}`
  return {
    bodies,
    filing: transactionApi.mtd({ base, token: 'kiln-grant', fraud: { 'Gov-Client-Connection-Method': 'WEB_APP_VIA_SERVER' } }),
    close: () => new Promise((done) => hmrc.close(done)),
  }
}

// Kiln's first quarter, September to November 2026, as its books give it.
const first = {
  currency: 'GBP',
  vatDueSales: 200_00,
  vatDueAcquisitions: 0,
  totalVatDue: 200_00,
  vatReclaimed: 100_00,
  netVatDue: 100_00,
  totalSales: 1000_00,
  totalPurchases: 500_00,
  totalSupplied: 0,
  totalAcquisitions: 0,
}

test('its first quarter\'s VAT return reads from its books and files through the Making Tax Digital driver in HMRC\'s body', async () => {
  assert.deepEqual(await transactionApi.vatReturn(su, '2026-09-01', '2026-11-30'), first)
  const hmrc = await standIn({ periodKey: '26A3', start: '2026-09-01', end: '2026-11-30', due: '2027-01-07' }, '000000000001')
  try {
    const filed = await transactionApi.file(su, { vrn: '100000001', periodKey: '26A3' }, hmrc.filing)
    assert.deepEqual([filed.start, filed.end, filed.filed.formBundleNumber], ['2026-09-01', '2026-11-30', '000000000001'])
    assert.deepEqual(hmrc.bodies, [
      {
        periodKey: '26A3',
        vatDueSales: 200,
        vatDueAcquisitions: 0,
        totalVatDue: 200,
        vatReclaimedCurrPeriod: 100,
        netVatDue: 100,
        totalValueSalesExVAT: 1000,
        totalValuePurchasesExVAT: 500,
        totalValueGoodsSuppliedExVAT: 0,
        totalAcquisitionsExVAT: 0,
        finalised: true,
      },
    ])
  } finally {
    await hmrc.close()
  }
})

test('the first quarter\'s clearing posts to vat-due, and the second quarter\'s return reads only its own sale and purchase, filed in turn', async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(name)} SET cella.clock = '2026-12-20'`)
  await app.end()
  app = new pg.Client({ user: 'cella_app', database: name })
  await app.connect()
  const record = async (date: string, label: string, lines: [string, 'debit' | 'credit', number][]) => {
    const out = await post({ date, label, lines: lines.map(([account, side, cents]) => ({ account, side, cents })) }, as(tom))
    assert.equal(out.state, 'settled', reason(out))
  }
  await record('2026-12-02', 'The first quarter\'s VAT cleared, as filed', [['2200', 'debit', 200_00], ['2201', 'credit', 100_00], ['2202', 'credit', 100_00]])
  await record('2026-12-09', 'Mugs sold to a café', [['1100', 'debit', 360_00], ['4000', 'credit', 300_00], ['2200', 'credit', 60_00]])
  await record('2026-12-14', 'Glazes bought', [['5000', 'debit', 100_00], ['2201', 'debit', 20_00], ['2100', 'credit', 120_00]])
  assert.deepEqual(await transactionApi.vatReturn(su, '2026-09-01', '2026-11-30'), first, 'the first quarter reads as it was filed')
  assert.deepEqual(await transactionApi.vatReturn(su, '2026-12-01', '2027-02-28'), {
    currency: 'GBP',
    vatDueSales: 60_00,
    vatDueAcquisitions: 0,
    totalVatDue: 60_00,
    vatReclaimed: 20_00,
    netVatDue: 40_00,
    totalSales: 300_00,
    totalPurchases: 100_00,
    totalSupplied: 0,
    totalAcquisitions: 0,
  })
  const hmrc = await standIn({ periodKey: '26A4', start: '2026-12-01', end: '2027-02-28', due: '2027-04-07' }, '000000000002')
  try {
    const filed = await transactionApi.file(su, { vrn: '100000001', periodKey: '26A4' }, hmrc.filing)
    assert.deepEqual([filed.start, filed.end, filed.filed.formBundleNumber], ['2026-12-01', '2027-02-28', '000000000002'])
    assert.deepEqual(hmrc.bodies, [
      {
        periodKey: '26A4',
        vatDueSales: 60,
        vatDueAcquisitions: 0,
        totalVatDue: 60,
        vatReclaimedCurrPeriod: 20,
        netVatDue: 40,
        totalValueSalesExVAT: 300,
        totalValuePurchasesExVAT: 100,
        totalValueGoodsSuppliedExVAT: 0,
        totalAcquisitionsExVAT: 0,
        finalised: true,
      },
    ])
  } finally {
    await hmrc.close()
  }
})

test('its accounts for the quarter are drawn from its books and written as iXBRL under its legal name', async () => {
  const drawn = await transactionApi.accounts(su, '2026-09-01', '2026-11-30')
  assert.deepEqual(drawn, {
    name: 'Kiln Co-operative Limited',
    currency: 'GBP',
    start: '2026-09-01',
    end: '2026-11-30',
    profitAndLoss: { turnover: 1000_00, costOfSales: 500_00, grossProfit: 500_00, administrative: 0, operatingProfit: 500_00, interest: 0, profit: 500_00 },
    balanceSheet: {
      fixed: 0,
      debtors: 0,
      cash: 2100_00,
      current: 2100_00,
      creditors: 100_00,
      netCurrent: 2000_00,
      lessCurrent: 2000_00,
      netAssets: 2000_00,
      capital: 1500_00,
      reserves: 0,
      retained: 500_00,
      equity: 2000_00,
    },
  })
  const doc = await transactionApi.ixbrl(su, '2026-09-01', '2026-11-30', { scheme: 'https://register.fca.org.uk/', id: '0000001' })
  assert.match(doc, /<ix:nonNumeric name="bus:EntityCurrentLegalOrRegisteredName" contextRef="period">Kiln Co-operative Limited<\/ix:nonNumeric>/)
  assert.match(doc, /<ix:nonFraction name="core:TurnoverRevenue" contextRef="period" unitRef="money"[^>]*>1,000\.00<\/ix:nonFraction>/)
  assert.match(doc, /<ix:nonFraction name="core:Equity" contextRef="capital" unitRef="money"[^>]*>1,500\.00<\/ix:nonFraction>/)
  assert.match(doc, /<xbrli:measure>iso4217:GBP<\/xbrli:measure>/)
})

test('the tree\'s build, Lanterne\'s, refuses to migrate Kiln\'s database, so its shell, which migrates first, never serves it', async () => {
  const run = spawnSync(process.execPath, [`${repo}tools/migrate.mjs`], { env: { ...process.env, PGDATABASE: name }, encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database holds another jurisdiction \(GB GBP 1 1 half-away-from-zero\) than the build names \(FR EUR 1 1 half-away-from-zero\)/)
  assert.deepEqual(await one('SELECT country FROM cella.jurisdiction'), { country: 'GB' })
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})
