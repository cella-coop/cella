// Every op on a record that exists judges its power over that record's
// own circle: `cella check flows` refuses an op with a power that
// registers no owning resolver and is not the root's by design, naming
// it, but those `tools/owned.mjs` lists, each making a record or keyed by
// a circle, with why; and a listed op that registers one, is the root's
// or holds no power (architecture/grafts.md, "Permission propagation").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { OWNED, read } from '../flows.mjs'

const tool = new URL('../flows.mjs', import.meta.url).pathname

// The feat sale's SQL: its sales, the powers its ops need, and `more`,
// how each op's circle is judged.
const sale = (more = '') => `CREATE SCHEMA sale;
CREATE TABLE sale.sale (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);
CREATE FUNCTION sale.owning(payload jsonb) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT r.circle FROM sale.sale r WHERE r.id = (owning.payload ->> 'sale'); END;
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('sale:sale:open', 'sell', NULL, 'sale'),
  ('sale:sale:void', 'sell', NULL, 'sale'),
  ('sale:sale:refund', 'sell', NULL, 'sale');
${more}`

// A tree's list of the ops with a power that register no owning resolver.
function listed(repo, ops) {
  mkdirSync(join(repo, 'tools'), { recursive: true })
  writeFileSync(join(repo, OWNED), `export const named = new Map(${JSON.stringify(ops.map((op) => [op, 'makes a sale']))})\n`)
}

// A throwaway tree: the feat sale, core's circles and the core graft
// whose register it calls, its list naming
// `sale:sale:open`, which makes a sale.
function tree(more = '') {
  const repo = mkdtempSync(join(tmpdir(), 'cella-owned-'))
  const at = (p) => join(repo, 'apps/org', p)
  mkdirSync(at('core/feats/circle'), { recursive: true })
  mkdirSync(at('core/feats/person'), { recursive: true })
  mkdirSync(at('core/grafts/circle-person/server/drivers/pg'), { recursive: true })
  writeFileSync(at('core/grafts/circle-person/server/drivers/pg/001.sql'), 'CREATE SCHEMA circle_person;\n')
  writeFileSync(at('app.toml'), 'name = "org"\n')
  mkdirSync(at('feats/sale/server/drivers/pg'), { recursive: true })
  writeFileSync(at('feats/sale/feat.toml'), 'name = "sale"\n')
  listed(repo, ['sale:sale:open'])
  const rewrite = (m) => writeFileSync(at('feats/sale/server/drivers/pg/001.sql'), sale(m))
  rewrite(more)
  return { repo, rewrite }
}

const run = (repo, ...args) => spawnSync(process.execPath, [tool, ...args, repo], { encoding: 'utf8' })

const owning = (op) => `SELECT circle_person.register_owning('${op}', 'sale.owning(jsonb)', 'sale');\n`

test('an op on its record with a power and no owning resolver is refused, naming it', async () => {
  const { repo } = tree(owning('sale:sale:void'))
  try {
    const { errors, owned } = await read(repo)
    assert.deepEqual(errors, [])
    assert.equal(owned.length, 1)
    assert.match(owned[0], /sale:sale:refund needs sell and registers no owning resolver, so its power would be judged over the circle its payload names: register how it reads its record's circle from the record by circle_person\.register_owning/)
    const checked = run(repo, '--check')
    assert.equal(checked.status, 1)
    assert.match(checked.stderr, /flows: 1 ops would judge their power over a circle their payload names/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('it passes once it registers one, by a literal call or an unnest of its words, once it is the root\'s by design, and once listed', async () => {
  const { repo, rewrite } = tree()
  try {
    for (const more of [
      owning('sale:sale:void') + owning('sale:sale:refund'),
      `SELECT circle_person.register_owning(op, 'sale.owning(jsonb)', 'sale') FROM unnest(ARRAY['sale:sale:void', 'sale:sale:refund']) AS op;\n`,
      owning('sale:sale:void') + `SELECT circle.register_rootward('sale:sale:refund', 'sale');\n`,
    ]) {
      rewrite(more)
      const { errors, owned } = await read(repo)
      assert.deepEqual([errors, owned], [[], []], more)
    }
    rewrite(owning('sale:sale:void'))
    listed(repo, ['sale:sale:open', 'sale:sale:refund'])
    assert.deepEqual((await read(repo)).owned, [])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a listed op that registers a resolver, is the root\'s or holds no power is refused, naming it', async () => {
  for (const [more, ops, refusal] of [
    [owning('sale:sale:open') + owning('sale:sale:void') + owning('sale:sale:refund'), ['sale:sale:open'], /sale:sale:open is listed in tools\/owned\.mjs, and it registers an owning resolver/],
    [`SELECT circle.register_rootward('sale:sale:open', 'sale');\n` + owning('sale:sale:void') + owning('sale:sale:refund'), ['sale:sale:open'], /sale:sale:open is listed in tools\/owned\.mjs, and it is the root's by design/],
    [owning('sale:sale:void') + owning('sale:sale:refund'), ['sale:sale:open', 'sale:sale:close'], /sale:sale:close is listed in tools\/owned\.mjs, and it holds no power/],
  ]) {
    const { repo } = tree(more)
    try {
      listed(repo, ops)
      const { errors, owned } = await read(repo)
      assert.deepEqual(errors, [])
      assert.equal(owned.length, 1, owned.join('\n'))
      assert.match(owned[0], refusal)
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  }
})

test('a registration the check cannot read, or one under another name, is refused', async () => {
  for (const [more, refusal] of [
    [`SELECT circle_person.register_owning(op, 'sale.owning(jsonb)', 'sale') FROM (VALUES ('sale:sale:void')) AS v(op);\n`, /calls circle_person\.register_owning with an argument that is neither a literal string nor a word of the unnest/],
    [owning('sale:sale:void').replace(`'sale');`, `'till');`) + owning('sale:sale:refund'), /registers by circle_person\.register_owning as till, not as itself, sale/],
  ]) {
    const { repo } = tree(more)
    try {
      const { errors } = await read(repo)
      assert.ok(errors.some((e) => refusal.test(e)), errors.join('\n'))
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  }
})

test('the tree\'s own SQL passes', async () => {
  const { errors, owned } = await read(new URL('../..', import.meta.url).pathname)
  assert.deepEqual([errors, owned], [[], []])
})
