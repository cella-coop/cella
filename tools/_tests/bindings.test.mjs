// The SQL check's bindings: a graft's op with a power registers each end
// it binds past the record it writes, by circle_person.register_binding,
// as itself and by a function in its own schema, or, binding nothing past
// its record but a member, which is no end, its graft declares each
// payload member naming one, by circle_person.register_unbound; an op
// doing neither is refused, with no exception (architecture/grafts.md,
// "Permission propagation").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bindings, checkSql } from '../sql-check.mjs'

const ledger = `CREATE SCHEMA ledger;
CREATE TABLE ledger.line (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);
`

const sale = `CREATE SCHEMA sale;
CREATE TABLE sale.sale (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);
`

// The check's errors and its bindings', over the feats ledger and sale
// and the graft ledger-sale joining them, beside core's circle-person,
// whose register an end is.
async function check(graft, feat = '') {
  const repo = mkdtempSync(join(tmpdir(), 'cella-bindings-'))
  try {
    const at = (p) => join(repo, 'apps/org', p)
    for (const [name, sql] of [['core/grafts/circle-person', 'CREATE SCHEMA circle_person;\n'], ['feats/ledger', ledger + feat], ['feats/sale', sale], ['grafts/ledger-sale', graft]]) {
      mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
      writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/').at(-1)}"\n`)
      writeFileSync(at(`${name}/server/drivers/pg/001.sql`), sql)
    }
    writeFileSync(at('app.toml'), 'name = "org"\n')
    const found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [], foreign: [] }
    const errors = await checkSql(repo, ['apps/org'], new Set(['cella', 'ledger', 'sale', 'ledger_sale', 'circle', 'circle_person']), found)
    return [...errors, ...bindings(found)].join('\n')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const power = `CREATE SCHEMA ledger_sale;
INSERT INTO cella.power (op, power, amount, owner) VALUES ('ledger-sale:line:bill', 'keep-books', NULL, 'ledger-sale');
`

const end = `CREATE FUNCTION ledger_sale.billed(sale text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT s.circle FROM sale.sale s WHERE s.id = billed.sale; END;
SELECT circle_person.register_binding('ledger-sale:line:bill', 'sale', 'ledger_sale.billed(text)', 'sell', 'ledger-sale');
`

test("a graft's op registering the end it binds passes", async () => {
  assert.equal(await check(power + end), '')
})

test("an end naming its kind, a sixth literal, passes, and one no literal is refused", async () => {
  assert.equal(await check(power + end.replace("'ledger-sale');", "'ledger-sale', 'sales');")), '')
  assert.match(await check(power + end.replace("'ledger-sale');", "'ledger-sale', kind);")), /calls circle_person.register_binding with an argument that is no literal string/)
})

test("a graft's op with a power and no end is refused, with no exception", async () => {
  assert.match(await check(power), /ledger-sale:line:bill registers a power and no end it binds: register the circle of each record its link binds/)
})

test('an end registered as another, or read by a function outside its own schema, is refused', async () => {
  assert.match(await check(power + end.replace("'sell', 'ledger-sale')", "'sell', 'sale')")), /registers an end of ledger-sale:line:bill by circle_person.register_binding as sale, not as itself, ledger-sale/)
  assert.match(await check(power + end.replace("'ledger_sale.billed(text)'", "'sale.circle_of(text)'")), /registers the end sale.circle_of\(text\) of ledger-sale:line:bill: an end is read by a function in its graft's own schema, ledger_sale/)
})

// A member is no end, as a person is: an op binding nothing past its
// record but a member registers none, and its graft declares so.
const member = `SELECT circle_person.register_unbound('ledger-sale:line:bill', 'member', 'ledger-sale');
`

test("a graft's op declared to bind only a member registers no end, and one undeclared is refused", async () => {
  assert.equal(await check(power + member), '')
  assert.match(await check(power), /ledger-sale:line:bill registers a power and no end it binds: .*declare each payload member naming one by circle_person.register_unbound/)
})

test('a member declared as another, by a feat, or of no graft op with a power, is refused', async () => {
  assert.match(await check(power + member.replace("'member', 'ledger-sale')", "'member', 'sale')")), /declares the member member of ledger-sale:line:bill by circle_person.register_unbound as sale, not as itself, ledger-sale/)
  assert.match(await check(power + member.replace("'ledger-sale:line:bill'", "'ledger-sale:line:gone'")), /declares the member member of ledger-sale:line:gone, which is no graft's op with a power/)
  assert.match(await check(power + member, member.replace("'ledger-sale')", "'ledger')")), /declares the member member of ledger-sale:line:bill by circle_person.register_unbound: only a graft declares/)
  assert.match(await check(power + member.replace("'member',", "member,")), /calls circle_person.register_unbound with an argument that is no literal string/)
})

// A feat's op a graft guards, whose guard reads the member its payload
// names: the graft declares that member, as of its own op.
const posts = `CREATE SCHEMA ledger_sale;
CREATE FUNCTION ledger_sale.posts(payload jsonb) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT NULL::text; END;
INSERT INTO cella.guard (op, fn, owner) VALUES ('ledger:line:post', 'ledger_sale.posts(jsonb)', 'ledger-sale');
SELECT circle_person.register_unbound('ledger:line:post', 'member', 'ledger-sale');
`
const posting = `INSERT INTO cella.power (op, power, amount, owner) VALUES ('ledger:line:post', 'keep-books', NULL, 'ledger');
`

test("a member declared of a feat's op with a power its graft guards passes, and of one it does not guard or with no power is refused", async () => {
  assert.equal(await check(posts, posting), '')
  assert.match(await check(posts), /declares the member member of ledger:line:post, which is no graft's op with a power, nor a feat's op with a power its graft guards/)
  assert.match(await check(posts.replace(/INSERT INTO cella.guard[^\n]*\n/, ''), posting), /declares the member member of ledger:line:post, which is no graft's op with a power, nor a feat's op with a power its graft guards/)
})
