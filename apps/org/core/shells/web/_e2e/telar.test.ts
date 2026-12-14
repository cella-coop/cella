// Telar, the Spanish fixture coop, end to end on a database of its own
// beside the seeded Lanterne: migrated under its own app.toml, so its
// jurisdiction record is Spain's and the ledger's feats hold Spain's data,
// and seeded from its fixture, founded as a cooperativa de trabajo
// asociado with every default of the form taken. Its books post to
// Spain's chart, its VAT rounds by Spain's mode, and a member pays a
// supplier within the statutes' limit, the entry the supplier role
// debited and the bank credited in Spain's codes, while a payment beyond
// it is refused. The tree's build, Lanterne's, refuses to migrate its
// database, so the tree's shell never serves it: a shell serves Telar
// once built from its own app.toml. Run by `cella test e2e telar`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import * as transactionApi from '@cella/org-transaction/api'
import { single, type Deps } from '@cella/org-db'
import { cella } from './cluster.ts'

const repo = new URL('../../../../../../', import.meta.url).pathname
const name = `${process.env.PGDATABASE ?? 'cella'}_telar`
const marc = 'marc@telar.example'

// Transaction's command, called with one item, answering its write's outcome.
const pay = single(transactionApi.pay)

let su: pg.Client
let app: pg.Client
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const as = (actor: string, label = 'laptop'): Deps => ({ db: app, actor, sign: signer('telar.example', actor, fixture(actor, label)) })
const reason = (o: { state: string }) => (o as { reason?: string }).reason ?? ''

before(async () => {
  cella(['db', 'reset', '--db', name, '--seed', 'telar'])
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

test('Telar\'s database holds Spain\'s jurisdiction record, and the ledger\'s feats Spain\'s codes', async () => {
  assert.deepEqual(await one('SELECT country, subdivision, currency, fiscal_month, fiscal_day, rounding FROM cella.jurisdiction'), {
    country: 'ES',
    subdivision: null,
    currency: 'EUR',
    fiscal_month: 1,
    fiscal_day: 1,
    rounding: 'half-away-from-zero',
  })
  const roles = ['bank', 'supplier', 'customer', 'sales', 'vat-collected', 'vat-deductible', 'capital-unpaid', 'capital-called', 'member-current']
  const { rows } = await su.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), {
    bank: '572',
    supplier: '400',
    customer: '430',
    sales: '705',
    'vat-collected': '477',
    'vat-deductible': '472',
    'capital-unpaid': '1030',
    'capital-called': '5580',
    'member-current': '551',
  })
  assert.deepEqual(await one(`SELECT account.code('paid-capital') AS code`), { code: '100' })
  // A line's VAT at Spain's 21 % rounds half a cent away from zero, as
  // Spain rounds it: 12,50 € of a line is 2,625 € of VAT, 2,63 €.
  assert.deepEqual(await one('SELECT cella.line_vat(1250, 21) AS vat'), { vat: '263' })
})

test('Telar is founded as a cooperativa de trabajo asociado, every default of its form taken', async () => {
  assert.deepEqual(await one(`SELECT op, cella.opened(1) ->> 'form' AS form, cella.opened(1) ->> 'motion' AS motion FROM cella.log WHERE n = 1`), {
    op: 'membership-motion:scope:found',
    form: 'cta-es',
    motion: 'm-2026-001',
  })
  const defaults = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM policy.default WHERE form = 'cta-es'`)).n
  assert.deepEqual(await all(`SELECT standing, count(*)::int AS n FROM policy.standing('ag', '2026-10-15') GROUP BY standing`), [{ standing: 'taken', n: defaults }])
  assert.deepEqual(await one(`SELECT c.procedure FROM circle.circle c WHERE c.assembly`), { procedure: 'consent' })
})

test('its books post to Spain\'s chart: the members\' capital under the capital social, a sale at 21 % VAT', async () => {
  assert.deepEqual(
    await all(`SELECT code, holder FROM account.account WHERE parent = account.code('paid-capital') ORDER BY code`),
    [
      { code: '10001', holder: 'lucia@telar.example' },
      { code: '10002', holder: 'marc@telar.example' },
      { code: '10003', holder: 'aitana@telar.example' },
    ],
  )
  const balances = await all<{ account: string; balance: string }>(
    `SELECT l.account, sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) AS balance
     FROM transaction.line l GROUP BY l.account ORDER BY l.account`,
  )
  assert.deepEqual(Object.fromEntries(balances.map((b) => [b.account, Number(b.balance)])), {
    '10001': -300000,
    '10002': -300000,
    '10003': -300000,
    '400': -60500,
    '430': 0,
    '472': 10500,
    '477': -21000,
    '572': 1021000,
    '623': 50000,
    '705': -100000,
  })
})

test('a member pays the proofreader within the statutes\' 2 000 €, posted to 400 and 572; 2 500 € is refused', async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(name)} SET cella.clock = '2026-10-20'`)
  app = new pg.Client({ user: 'cella_app', database: name })
  await app.connect()
  const paid = await pay({ date: '2026-10-20', label: 'Proofreading of the annual report', cents: 605_00 }, as(marc))
  assert.equal(paid.state, 'settled', reason(paid))
  const entry = paid.state === 'settled' ? paid.value.entry : ''
  assert.deepEqual(
    await all('SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY n', [entry]),
    [{ account: '400', side: 'debit', cents: '60500' }, { account: '572', side: 'credit', cents: '60500' }],
  )
  assert.deepEqual(
    await one(`SELECT coalesce(sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)::int AS owed FROM transaction.line l WHERE l.account = '400'`),
    { owed: 0 },
  )
  const before = await head()
  const beyond = await pay({ date: '2026-10-20', label: 'A year of proofreading', cents: 2500_00 }, as(marc))
  assert.equal(beyond.state, 'refused')
  assert.match(reason(beyond), /the actor holds no mandate for pay-supplier up to 2500\.00 EUR/)
  assert.equal(await head(), before)
})

test('the tree\'s build, Lanterne\'s, refuses to migrate Telar\'s database, so its shell, which migrates first, never serves it', async () => {
  const run = spawnSync(process.execPath, [`${repo}tools/migrate.mjs`], { env: { ...process.env, PGDATABASE: name }, encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database holds another jurisdiction \(ES EUR 1 1 half-away-from-zero\) than the build names \(FR EUR 1 1 half-away-from-zero\)/)
  assert.deepEqual(await one('SELECT country FROM cella.jurisdiction'), { country: 'ES' })
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})
