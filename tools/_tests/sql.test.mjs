// The one reading of the tree's SQL (tools/sql.mjs, enforcement.md, "How
// the checks read the SQL"): a text is parsed once a run and every tool
// gets the same tree; what a file's SQL says is read from its statements
// and its bodies, never its comments; and the SQL check's facts are
// computed once and read back by the next process asking for the same
// tree, and computed again once a file differs. Run by `cella test tools`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { deserialize, serialize } from 'node:v8'
import { calls, constants, parse, trees } from '../sql.mjs'
import { slice } from '../guards.mjs'

const facts = new URL('../sql-check.mjs', import.meta.url).href

function tree(files, { git = false } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'sql-'))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  if (git) {
    execFileSync('git', ['init', '-q'], { cwd: repo })
  }
  return repo
}

// The SQL check's refusals over a tree, as a process of its own reads them.
const refusals = (repo) =>
  JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `const { facts } = await import(${JSON.stringify(facts)}); console.log(JSON.stringify((await facts(process.argv[1])).errors))`, repo], { encoding: 'utf8' }))

test('a text is parsed once a run: every tool asking gets the same tree', () => {
  const text = 'SELECT 1;'
  assert.equal(parse(text), parse(text))
  assert.throws(() => parse('SELECT FROM WHERE;'))
  assert.throws(() => parse('SELECT FROM WHERE;'))
})

test('a file\'s SQL is read from its statements and bodies, never its comments', () => {
  const text = `-- SELECT cella.lets_fold('a:b:c', 1, 'a.f(jsonb)', 'a');
/* SELECT cella.lets_version('a:b:c', 'done', 1); */
CREATE FUNCTION a.f(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM cella.lets_version('a:b:c', 'made', 1); END $$;
CREATE FUNCTION a.g() RETURNS text LANGUAGE sql AS $$ SELECT 'a:b:d' $$;
DO $$ BEGIN PERFORM cella.lets_version('a:b:e', 'kept', 2); END $$;`
  assert.deepEqual(calls(text).filter((c) => c.name.startsWith('cella.')), [
    { name: 'cella.lets_version', args: ['a:b:c', 'made', 1] },
    { name: 'cella.lets_version', args: ['a:b:e', 'kept', 2] },
  ])
  assert.ok(constants(text).includes('a:b:d'))
  assert.equal(trees(text), trees(text))
  assert.deepEqual(trees('SELECT FROM WHERE;'), [])
})

test('a slice registers a guard where its parsed SQL inserts one, never where a comment says it does', () => {
  const pg = 'apps/org/feats/task/server/drivers/pg'
  const hidden = tree({ [`${pg}/001.sql`]: "/* INSERT INTO cella.guard (op, fn, owner) VALUES ('task:task:make', 'task.g(jsonb)', 'task'); */\nSELECT 1;\n" })
  assert.equal(slice(hidden, pg).guarded, false)
  const said = tree({ [`${pg}/001.sql`]: "INSERT INTO cella.guard (op, fn, owner) VALUES ('task:task:make', 'task.g(jsonb)', 'task');\n" })
  assert.equal(slice(said, pg).guarded, true)
  const asked = tree({ [`${pg}/001.sql`]: "SELECT motion.register_ask_guard('task:task:make', 'task.g(jsonb)');\n" })
  assert.equal(slice(asked, pg).guarded, true)
})

test('the SQL check\'s facts are kept in a work tree and read back by the next process, until a file differs', () => {
  const sql = 'apps/org/core/sql/001-core.sql'
  const repo = tree({ 'apps/org/app.toml': 'name = "org"\n', [sql]: 'CREATE SCHEMA core;\n' }, { git: true })
  const kept = join(repo, '.data', 'sql-facts.v8')
  const first = refusals(repo)
  assert.ok(existsSync(kept))
  // The next process reads what is kept rather than checking again.
  const saved = deserialize(readFileSync(kept))
  writeFileSync(kept, serialize({ ...saved, errors: ['read back'] }))
  assert.deepEqual(refusals(repo), ['read back'])
  // A file that differs makes another key, so the tree is checked again.
  writeFileSync(join(repo, sql), 'CREATE SCHEMA core;\nSELECT 1;\n')
  assert.deepEqual(refusals(repo), first)
})

test('a tree that is no work tree keeps no facts', () => {
  const repo = tree({ 'apps/org/app.toml': 'name = "org"\n', 'apps/org/core/sql/001-core.sql': 'CREATE SCHEMA core;\n' })
  refusals(repo)
  assert.equal(existsSync(join(repo, '.data', 'sql-facts.v8')), false)
})
