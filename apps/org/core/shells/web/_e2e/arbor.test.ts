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
// sets on what the capital earns. The tree's build, Lanterne's, refuses
// to migrate its database, so the tree's shell never serves it: a shell
// serves Arbor once built from its own app.toml. Run by `cella test e2e
// arbor`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import * as transactionApi from '@cella/org-transaction/api'
import { single, type Deps } from '@cella/org-db'
import { cella } from './cluster.ts'

const repo = new URL('../../../../../../', import.meta.url).pathname
const name = `${process.env.PGDATABASE ?? 'cella'}_arbor`
const mateo = 'mateo@arbor.example'

// Transaction's command, called with one item, answering its write's outcome.
const pay = single(transactionApi.pay)

let su: pg.Client
let app: pg.Client
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const as = (actor: string, label = 'laptop'): Deps => ({ db: app, actor, sign: signer('arbor.example', actor, fixture(actor, label)) })
const reason = (o: { state: string }) => (o as { reason?: string }).reason ?? ''

before(async () => {
  cella(['db', 'reset', '--db', name, '--seed', 'arbor'])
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
