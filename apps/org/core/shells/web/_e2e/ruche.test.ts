// Ruche, the Canadian fixture coop, end to end on a database of its own
// beside the seeded Lanterne: migrated under its own app.toml, so its
// jurisdiction record is Canada's, Quebec's and Montréal's, and the
// ledger's feats hold their data, and seeded from its fixture, founded as
// a worker cooperative under Quebec's Cooperatives Act with every default
// of the form taken. Its books post to the Canadian chart, a sale's GST
// and QST owed in one account, and a member pays a supplier within their
// mandate's limit, the entry the supplier role debited and the bank
// credited in the Canadian codes, while a payment beyond it is refused. A
// member issues an invoice at Quebec's 14.975 %, the province's sum the
// VAT library holds, its tax posted to 2200, and its GST/HST number
// printed, since a line carries tax; a line delivered in Ontario names
// the HST there. The tree's build, Lanterne's, refuses to migrate its
// database, so the tree's shell never serves it: a shell serves Ruche
// once built from its own app.toml. Run by `cella test e2e ruche`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import * as transactionApi from '@cella/org-transaction/api'
import * as postedApi from '@cella/org-graft-invoice-transaction/api'
import { single, type Deps } from '@cella/org-db'
import { cella } from './cluster.ts'

const repo = new URL('../../../../../../', import.meta.url).pathname
const name = `${process.env.PGDATABASE ?? 'cella'}_ruche`
const youssef = 'youssef@ruche.example'

// Transaction's command, called with one item, answering its write's outcome.
const pay = single(transactionApi.pay)
// An invoice issued and posted to the books in one write, as the shell's
// form issues it where the books are installed.
const issue = single(postedApi.issue)

let su: pg.Client
let app: pg.Client
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const as = (actor: string, label = 'laptop'): Deps => ({ db: app, actor, sign: signer('ruche.example', actor, fixture(actor, label)) })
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
  // Quebec's GST and QST on a line, 14.975 %: 599 CAD on 4 000 CAD.
  assert.deepEqual(await one('SELECT cella.line_vat(400000, 14.975) AS vat'), { vat: '59900' })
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

test('its books post to the Canadian chart: the members\' capital under 3100, a sale\'s GST and QST owed in 2200', async () => {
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
    '2200': -59900,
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

test('a member issues an invoice at Quebec\'s 14.975 %, posted to 2200 and printing the GST/HST number, and a line delivered in Ontario names the HST there', async () => {
  const sold = {
    series: 'A-2026',
    bill_to: 'Coopérative d\'habitation du Plateau',
    bill_address: '1200 avenue du Mont-Royal Est\nMontréal (Québec) H2J 1Y1',
    label: 'Website and printed brochures',
    lines: [
      { description: 'Website build', quantity: '1', unit_price: 4000_00, vat_thousandths: 14_975 },
      { description: 'Brochures for the Ottawa office', quantity: '2', unit_price: 150_00, vat_thousandths: 13_000 },
    ],
  }
  const out = await issue(sold, as(youssef))
  assert.equal(out.state, 'settled', reason(out))
  const made = out.state === 'settled' ? out.value : null
  // 599 CAD on the website, 39 CAD of HST on 300 CAD of brochures.
  assert.deepEqual({ invoice: made?.invoice, currency: made?.currency, net: made?.net, vat: made?.vat, total: made?.total }, {
    invoice: 'A-2026-0001', currency: 'CAD', net: 4300_00, vat: 638_00, total: 4938_00,
  })
  assert.deepEqual(
    await all(`SELECT n, invoice.percent(vat_rate)::text AS rate FROM invoice.line WHERE invoice = 'A-2026-0001' ORDER BY n`),
    [{ n: 1, rate: '14.975' }, { n: 2, rate: '13.00' }],
  )
  assert.deepEqual(await one(`SELECT seller ->> 'vat' AS vat FROM invoice.invoice WHERE id = 'A-2026-0001'`), { vat: '000000000 RT0001' })
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY account', [made?.entry]),
    [
      { account: '1200', side: 'debit', cents: '493800' },
      { account: '2200', side: 'credit', cents: '63800' },
      { account: '4000', side: 'credit', cents: '430000' },
    ],
  )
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
