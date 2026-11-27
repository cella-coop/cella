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
// serves it: a shell serves Kiln once built from its own app.toml. Run
// by `cella test e2e kiln`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import * as transactionApi from '@cella/org-transaction/api'
import { single, type Deps } from '@cella/org-db'
import { cella } from './cluster.ts'

const repo = new URL('../../../../../../', import.meta.url).pathname
const name = `${process.env.PGDATABASE ?? 'cella'}_kiln`
const tom = 'tom@kiln.example'

// Transaction's command, called with one item, answering its write's outcome.
const pay = single(transactionApi.pay)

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

test('the tree\'s build, Lanterne\'s, refuses to migrate Kiln\'s database, so its shell, which migrates first, never serves it', async () => {
  const run = spawnSync(process.execPath, [`${repo}tools/migrate.mjs`], { env: { ...process.env, PGDATABASE: name }, encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database holds another jurisdiction \(GB GBP 1 1 half-away-from-zero\) than the build names \(FR EUR 1 1 half-away-from-zero\)/)
  assert.deepEqual(await one('SELECT country FROM cella.jurisdiction'), { country: 'GB' })
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})
