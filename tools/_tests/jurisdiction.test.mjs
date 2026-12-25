// cella migrate writes the coop's jurisdiction record from the one
// `cella registry` made, `core/notary/jurisdiction.json`, as soon as
// core's migration makes its table and before any migration after it,
// which may read it, and a database keeps it: a build naming another is
// refused; and it writes each slice's jurisdiction data whole in every
// run. It runs on the dev
// cluster, by the PG* variables `cella test tools` sets, in a database of
// its own, over a tree of core alone, the migrate tool copied into it.
// `--app` migrates under another app.toml's record and data instead,
// refused where it installs other feats than the build carries.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const repo = fileURLToPath(new URL('../..', import.meta.url))
const DB = 'cella_tools_jurisdiction'
const tree = mkdtempSync(join(tmpdir(), 'cella-jurisdiction-'))
const core = join(tree, 'apps/org/core/sql')

const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const record = (country, currency) =>
  write(join(tree, 'apps/org/core/notary/jurisdiction.json'), JSON.stringify({ country, subdivision: null, locality: null, currency, fiscal_month: 1, fiscal_day: 1, rounding: 'half-even' }))
const migrate = () => spawnSync(process.execPath, [join(tree, 'tools/migrate.mjs')], { env: { ...process.env, PGDATABASE: DB }, encoding: 'utf8' })
async function query(text) {
  const db = new pg.Client({ database: DB })
  await db.connect()
  try {
    return (await db.query(text)).rows
  } finally {
    await db.end()
  }
}

before(async () => {
  const admin = new pg.Client()
  await admin.connect()
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
  await admin.query(`CREATE DATABASE ${DB}`)
  await admin.end()
  mkdirSync(join(tree, 'tools'))
  for (const tool of ['migrate.mjs', 'migrations.mjs', 'slices.mjs', 'repo.mjs']) {
    copyFileSync(join(repo, 'tools', tool), join(tree, 'tools', tool))
  }
  symlinkSync(join(repo, 'node_modules'), join(tree, 'node_modules'))
  write(join(tree, 'apps/org/app.toml'), 'name = "org"\n')
  write(join(core, '001-cella.sql'), `CREATE SCHEMA cella;

CREATE TABLE cella.jurisdiction (one boolean PRIMARY KEY DEFAULT true, country char(2) NOT NULL, subdivision text, locality text,
  currency char(3) NOT NULL, fiscal_month smallint NOT NULL, fiscal_day smallint NOT NULL, rounding text NOT NULL);\n`)
  // A later migration reads the base currency as it runs.
  write(join(core, '002-reads.sql'), `CREATE TABLE cella.seen AS SELECT currency FROM cella.jurisdiction;\n`)
})

after(async () => {
  const admin = new pg.Client()
  await admin.connect()
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
  await admin.end()
  rmSync(tree, { recursive: true, force: true })
})

test('a build with no record made by the registry is refused', () => {
  const run = migrate()
  assert.equal(run.status, 1)
  assert.match(run.stderr, /no core\/notary\/jurisdiction\.json: run `cella registry` to make it from app\.toml/)
})

test('the record is written before the migrations after core\'s, which read it', async () => {
  record('CA', 'CAD')
  const run = migrate()
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(await query('SELECT currency FROM cella.seen'), [{ currency: 'CAD' }])
  assert.deepEqual(await query('SELECT country, currency FROM cella.jurisdiction'), [{ country: 'CA', currency: 'CAD' }])
})

test('a database keeps the record it was made with, a build naming another refused and the same passing', async () => {
  record('FR', 'EUR')
  const run = migrate()
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database holds another jurisdiction \(CA CAD 1 1 half-even\) than the build names \(FR EUR 1 1 half-even\): an org changes its jurisdiction by a rebuild, `cella db reset`/)
  assert.deepEqual(await query('SELECT country, currency FROM cella.jurisdiction'), [{ country: 'CA', currency: 'CAD' }])
  record('CA', 'CAD')
  assert.equal(migrate().status, 0)
})

test('each slice\'s jurisdiction data is written whole in every run, from the data the registry made', async () => {
  write(join(core, '003-data.sql'), 'CREATE TABLE cella.jurisdiction_data (slice text PRIMARY KEY, data jsonb NOT NULL);\n')
  const none = migrate()
  assert.equal(none.status, 1)
  assert.match(none.stderr, /no core\/notary\/jurisdiction-data\.json: run `cella registry` to make it from app\.toml/)
  const data = (held) => write(join(tree, 'apps/org/core/notary/jurisdiction-data.json'), JSON.stringify(held))
  data({ transaction: { codes: { bank: '1000' } }, account: { codes: { 'paid-capital': '3000' } } })
  const run = migrate()
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(await query('SELECT slice, data FROM cella.jurisdiction_data ORDER BY slice'), [
    { slice: 'account', data: { codes: { 'paid-capital': '3000' } } },
    { slice: 'transaction', data: { codes: { bank: '1000' } } },
  ])
  // A later build's data replaces it, a slice it holds none for gone.
  data({ transaction: { codes: { bank: '1010' } } })
  assert.equal(migrate().status, 0)
  assert.deepEqual(await query('SELECT slice, data FROM cella.jurisdiction_data'), [{ slice: 'transaction', data: { codes: { bank: '1010' } } }])
})

test('--app migrates under another app.toml\'s record and data, refused where it installs other feats than the build', async () => {
  copyFileSync(join(repo, 'tools', 'registry.mjs'), join(tree, 'tools', 'registry.mjs'))
  write(join(tree, 'apps/org/core/notary/rs/src/surface.rs'), "INSERT INTO cella.currency (code, exponent)\nSELECT c, 2 FROM unnest(ARRAY['CAD','EUR']) c;\nREVOKE ALL ON cella.currency FROM PUBLIC;\n")
  write(join(tree, 'apps/org/core/feats/circle/built.json'), '[]\n')
  const app = join(tree, 'apps/org/fixtures/other/app.toml')
  const on = (feats) => {
    write(app, `coop = "Other"\nfeats = [${feats}]\ngrafts = []\n[jurisdiction]\ncountry = "ES"\ncurrency = "EUR"\nfiscal_year = "01-01"\n`)
    return spawnSync(process.execPath, [join(tree, 'tools/migrate.mjs'), '--app', app], { env: { ...process.env, PGDATABASE: DB }, encoding: 'utf8' })
  }
  const other = on('"task"')
  assert.equal(other.status, 2)
  assert.match(other.stderr, /apps\/org\/fixtures\/other\/app\.toml installs other feats than the build carries, which its shell serves: name the build's, none/)
  const admin = new pg.Client()
  await admin.connect()
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
  await admin.query(`CREATE DATABASE ${DB}`)
  await admin.end()
  const run = on('')
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(await query('SELECT country, currency, rounding FROM cella.jurisdiction'), [{ country: 'ES', currency: 'EUR', rounding: 'half-away-from-zero' }])
  assert.deepEqual(await query('SELECT slice, data FROM cella.jurisdiction_data'), [])
})
