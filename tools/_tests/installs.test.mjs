// cella migrate holds the feats a database installed, `circle.installed_feat`,
// to the feats the build carries, those `cella registry` wrote from
// `app.toml` into `core/feats/circle/built.json`: a build with no list is
// refused, and so is one lacking a feat the database installed, naming
// each, the run rolled back; a build carrying every one, and more,
// passes (architecture/axioms.md, "IV. Composition"); and it holds the feats
// the log holds entries of, `cella.log`, to the same list, a graft's op
// counting for each feat it joins and core's never asked of it: a log
// holding an entry of a feat the build lacks, retired or not, is
// refused, naming each feat and how many entries name it, and the same
// build carrying them passes (architecture/axioms.md, "V. Evolution"). It runs on the dev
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
const DB = 'cella_tools_installs'
const tree = mkdtempSync(join(tmpdir(), 'cella-installs-'))
const core = join(tree, 'apps/org/core/sql')

const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const built = (feats) => write(join(tree, 'apps/org/core/feats/circle/built.json'), JSON.stringify(feats))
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
  // The installs, as an org's motions left them.
  write(join(core, '001-installs.sql'), `CREATE SCHEMA circle;

CREATE TABLE circle.installed_feat (feat text PRIMARY KEY);
INSERT INTO circle.installed_feat VALUES ('project'), ('report'), ('returns');\n`)
  // The log, its entries' ops each naming its slice first.
  write(join(core, '002-log.sql'), `CREATE SCHEMA cella;

CREATE TABLE cella.log (n bigint PRIMARY KEY, op text NOT NULL);
INSERT INTO cella.log VALUES (1, 'circle:circle:found'), (2, 'project:project:open');\n`)
  mkdirSync(join(tree, 'apps/org/core/feats/circle'), { recursive: true })
})

after(async () => {
  const admin = new pg.Client()
  await admin.connect()
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
  await admin.end()
  rmSync(tree, { recursive: true, force: true })
})

test('a build with no list of the feats it carries is refused', async () => {
  const run = migrate()
  assert.equal(run.status, 1)
  assert.match(run.stderr, /no core\/feats\/circle\/built\.json: run `cella registry` to make it from app\.toml/)
  assert.deepEqual(await query(`SELECT to_regclass('circle.installed_feat') AS t`), [{ t: null }], 'the run is rolled back')
})

test('a database that installed feats the build does not carry is refused, naming each, and rolled back', async () => {
  built(['motion', 'project'])
  const run = migrate()
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database installed report and returns, which the build does not carry: build it from an app\.toml naming them, `cella registry`/)
  assert.deepEqual(await query(`SELECT to_regclass('circle.installed_feat') AS t`), [{ t: null }])
  built(['motion', 'project', 'report'])
  assert.match(migrate().stderr, /this database installed returns, which the build does not carry: build it from an app\.toml naming it, `cella registry`/)
})

test('a build carrying every feat the database installed, and more, passes', async () => {
  built(['motion', 'project', 'report', 'returns', 'task'])
  const run = migrate()
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual((await query('SELECT feat FROM circle.installed_feat ORDER BY feat')).map((r) => r.feat), ['project', 'report', 'returns'])
})

test('a database already migrated, with no migration left to run, is still refused a build lacking a feat it installed', async () => {
  // A motion installs one more feat after the last migration ran.
  await query(`INSERT INTO circle.installed_feat VALUES ('ballot')`)
  const run = migrate()
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database installed ballot, which the build does not carry: build it from an app\.toml naming it, `cella registry`/)
  built(['ballot', 'motion', 'project', 'report', 'returns', 'task'])
  assert.equal(migrate().status, 0)
})

test('a log holding entries of a feat the build does not carry, retired or not, is refused, naming each and how many entries name it', async () => {
  // An org recorded tasks and assigned one, then retired task by motion,
  // its row kept with its day, and left it out of its app.toml.
  await query(`INSERT INTO cella.log VALUES (3, 'task:task:create'), (4, 'task:task:move'), (5, 'membership-task:task:assign')`)
  built(['ballot', 'motion', 'project', 'report', 'returns'])
  const run = migrate()
  assert.equal(run.status, 1)
  assert.match(run.stderr, /this database's log holds entries of membership \(1 entry\) and task \(3 entries\), which the build does not carry: a feat with entries in the log is only retired, never left out; build it from an app\.toml naming them, `cella registry`/)
  assert.doesNotMatch(run.stderr, /circle/, "core's ops are never asked of the list")
  built(['ballot', 'membership', 'motion', 'project', 'report', 'returns'])
  assert.match(migrate().stderr, /this database's log holds entries of task \(3 entries\), which the build does not carry: a feat with entries in the log is only retired, never left out; build it from an app\.toml naming it, `cella registry`/)
})

test('the same build carrying every feat the log names passes', async () => {
  built(['ballot', 'membership', 'motion', 'project', 'report', 'returns', 'task'])
  const run = migrate()
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual((await query('SELECT count(*)::int AS n FROM cella.log'))[0].n, 5)
})
