// cella migrate writes the coop's jurisdiction record from the one
// `cella registry` made, `core/notary/jurisdiction.json`, as soon as
// core's migration makes its table and before any migration after it,
// which may read it; it writes a changed one to a database whose log is
// empty, and refuses it where the log holds entries. It runs on the dev
// cluster, by the PG* variables `cella test tools` sets, in a database of
// its own, over a tree of core alone, the migrate tool copied into it.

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
  write(join(tree, 'apps/org/core/notary/jurisdiction.json'), JSON.stringify({ country, subdivision: null, locality: null, currency, fiscal_month: 1, fiscal_day: 1 }))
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
  for (const tool of ['migrate.mjs', 'migrations.mjs']) {
    copyFileSync(join(repo, 'tools', tool), join(tree, 'tools', tool))
  }
  symlinkSync(join(repo, 'node_modules'), join(tree, 'node_modules'))
  write(join(tree, 'apps/org/feat.toml'), 'name = "org"\n')
  write(join(core, '001-cella.sql'), `CREATE SCHEMA cella;
CREATE TABLE cella.log (n bigint);
CREATE TABLE cella.jurisdiction (one boolean PRIMARY KEY DEFAULT true, country char(2) NOT NULL, subdivision text, locality text,
  currency char(3) NOT NULL, fiscal_month smallint NOT NULL, fiscal_day smallint NOT NULL);\n`)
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

test('a changed record is written while the log is empty, and refused once it holds entries', async () => {
  record('IS', 'ISK')
  assert.equal(migrate().status, 0)
  assert.deepEqual(await query('SELECT country, currency FROM cella.jurisdiction'), [{ country: 'IS', currency: 'ISK' }])
  await query('INSERT INTO cella.log VALUES (1)')
  assert.equal(migrate().status, 0, 'the same record passes')
  record('FR', 'EUR')
  const run = migrate()
  assert.equal(run.status, 1)
  assert.match(run.stderr, /the build names another jurisdiction \(FR, EUR\) than this database's \(IS, ISK\), whose log holds entries: a coop changes its jurisdiction by a rebuild, `cella db reset`/)
  assert.deepEqual(await query('SELECT country, currency FROM cella.jurisdiction'), [{ country: 'IS', currency: 'ISK' }])
})
