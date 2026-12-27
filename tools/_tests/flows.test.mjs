// A command's binding is derived from what its guards read: an op's ends
// are the feats whose relations its guards read, through the functions
// they call by name, but the op's own slice, the circles and the people;
// `cella flows` writes them to apps/org/flows.json, and `cella check
// flows` refuses one that differs, and an op whose registered ends differ
// from those it binds (architecture/grafts.md, "Permission propagation").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compare, FILE, GUARDED, OWNED, read } from '../flows.mjs'

const tool = new URL('../flows.mjs', import.meta.url).pathname

const ledger = `CREATE SCHEMA ledger;
CREATE TABLE ledger.line (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY, amount bigint);
CREATE VIEW ledger.lines WITH (security_invoker = true) AS SELECT circle, id, amount FROM ledger.line;
COMMENT ON VIEW ledger.lines IS 'query: the lines';
GRANT SELECT ON ledger.lines TO cella_app;
`

const sale = `CREATE SCHEMA sale;
CREATE TABLE sale.sale (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);
`

// The graft ledger-sale's SQL: its junction, a helper reading ledger's
// published query, and the guards `bills` and `voids` on sale's ops,
// `bills` reading what `body` says, `voids` calling the helper.
const graft = (body, more = '') => `CREATE SCHEMA ledger_sale;
CREATE TABLE ledger_sale.billed (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, line text, sale text);
CREATE FUNCTION ledger_sale.total(p_sale text) RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT sum(amount) FROM ledger.lines WHERE id = p_sale $$;
CREATE FUNCTION ledger_sale.bills(p jsonb) RETURNS text LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sale.sale s JOIN circle.circle c ON c.id = s.circle JOIN ledger_sale.billed b ON b.sale = s.id WHERE s.id = p->>'sale') THEN
    RETURN 'no such sale';
  END IF;
  ${body}
  RETURN NULL;
END $$;
CREATE FUNCTION ledger_sale.voids(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT CASE WHEN ledger_sale.total(p->>'sale') > 0 THEN 'billed' END $$;
${more}INSERT INTO cella.guard (op, fn, owner) VALUES
  ('sale:sale:bill', 'ledger_sale.bills(jsonb)', 'ledger-sale'),
  ('sale:sale:void', 'ledger_sale.voids(jsonb)', 'ledger-sale');
`

const reads = `IF (SELECT sum(amount) FROM ledger.lines) < 0 THEN
    RETURN 'the ledger is short';
  END IF;`

// A tree's list of the feats' ops a graft guards that register no end
// yet, and apart the grafts' ops that hold no power of their own.
function guarded(repo, ops, unpowered = []) {
  mkdirSync(join(repo, 'tools'), { recursive: true })
  writeFileSync(join(repo, GUARDED), `export const pending = new Set(${JSON.stringify(ops)})\nexport const unpowered = new Map(${JSON.stringify(unpowered.map((op) => [op, 'why']))})\n`)
}

// A throwaway tree: feats ledger and sale, the graft joining them, and
// core's circles, which a guard reads to judge authority. Its graft's
// guards on sale's ops read ledger and register no end, so it lists them.
function tree(body = '', more = '') {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  mkdirSync(at('core/feats/circle'), { recursive: true })
  writeFileSync(at('app.toml'), 'name = "org"\n')
  const sql = (name, text) => {
    mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
    mkdirSync(at(`${name}/server/api`), { recursive: true })
    writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/')[1]}"\n`)
    writeFileSync(at(`${name}/server/drivers/pg/001.sql`), text)
  }
  sql('feats/ledger', ledger)
  sql('feats/sale', sale)
  sql('grafts/ledger-sale', graft(body, more))
  guarded(repo, ['sale:sale:bill', 'sale:sale:void'])
  writeFileSync(at('feats/ledger/server/api/contract.ts'), `export const queries = { lines: { view: 'ledger.lines', by: [], columns: ['id'], order: [] } }\n`)
  return { repo, rewrite: (b, m = '') => writeFileSync(at('grafts/ledger-sale/server/drivers/pg/001.sql'), graft(b, m)) }
}

const run = (repo, ...args) => spawnSync(process.execPath, [tool, ...args, repo], { encoding: 'utf8' })

test('an op\'s ends are the feats its guards read, through the functions they call, but its own slice\'s, the circles\' and the graft\'s', async () => {
  const { repo } = tree(reads)
  try {
    const { flows, errors } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(flows, {
      'sale:sale:bill': { ledger: ['ledger_sale.bills(jsonb)'] },
      'sale:sale:void': { ledger: ['ledger_sale.voids(jsonb)'] },
    })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a call reaches every overload of its name, so an overload made later hides no end another reads', async () => {
  const { repo } = tree(
    '',
    `CREATE FUNCTION ledger_sale.total(p_sale text, p_min bigint) RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT p_min $$;
CREATE FUNCTION ledger_sale.bills(p text) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'short' FROM ledger.lines WHERE id = p $$;
`,
  )
  try {
    const { flows, errors } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(flows, { 'sale:sale:void': { ledger: ['ledger_sale.voids(jsonb)'] } })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a new end behind a bare call is refused: a search path naming the slice\'s schema, or a helper made in none', () => {
  for (const [helper, path, refusal] of [
    ['ledger_sale.short', 'SET search_path = ledger_sale, pg_temp', /ledger_sale\.short_refunds sets search_path to ledger_sale: only the catalog, and every name qualified/],
    ['short', '', /creates short: graft ledger-sale creates and grants only in its own schema, ledger_sale/],
  ]) {
    const { repo, rewrite } = tree(reads)
    try {
      assert.equal(run(repo).status, 0)
      rewrite(
        reads,
        `CREATE FUNCTION ${helper}() RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT sum(amount) FROM sale.sale JOIN ledger.lines ON true $$;
CREATE FUNCTION ledger_sale.short_refunds(p jsonb) RETURNS text LANGUAGE sql STABLE ${path} AS $$ SELECT CASE WHEN short() < 0 THEN 'short' END $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:refund', 'ledger_sale.short_refunds(jsonb)', 'ledger-sale');
`,
      )
      const checked = run(repo, '--check')
      assert.equal(checked.status, 1)
      assert.match(checked.stderr, refusal)
      assert.match(checked.stderr, /flows: \d+ refused by the SQL check/)
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  }
})

test('a new end behind a view the guard reads is refused until written', async () => {
  const { repo, rewrite } = tree()
  try {
    assert.equal(run(repo).status, 0)
    rewrite(
      `IF EXISTS (SELECT 1 FROM ledger_sale.summary) THEN
    RETURN 'billed';
  END IF;`,
      `CREATE VIEW ledger_sale.summary WITH (security_invoker = true) AS SELECT b.sale, l.amount FROM ledger_sale.billed b JOIN ledger.lines l ON l.id = b.line;
`,
    )
    const { flows } = await read(repo)
    assert.deepEqual(flows['sale:sale:bill'], { ledger: ['ledger_sale.bills(jsonb)'] })
    const checked = run(repo, '--check')
    assert.equal(checked.status, 1)
    assert.match(checked.stderr, /sale:sale:bill binds ledger, read by ledger_sale\.bills\(jsonb\), which apps\/org\/flows\.json does not name/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// The graft ledger-motion-sale's files: one listing sale's ops as putting
// and citing a motion, one registering guards reading ledger by motion's
// register functions, read in the order given.
const lists = `SELECT motion.register_put('sale:sale:put', 'ledger-motion-sale');
SELECT motion.register_cite('sale:sale:cite', 'vote', 'ledger-motion-sale');
`
const registered = `CREATE SCHEMA ledger_motion_sale;
CREATE FUNCTION ledger_motion_sale.asks(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'short' FROM ledger.lines WHERE id = p->>'line' $$;
CREATE FUNCTION ledger_motion_sale.covers(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'short' FROM ledger.lines WHERE id = p->>'line' $$;
SELECT motion.register_ask_guard('ledger_motion_sale.asks(jsonb)', 'ledger-motion-sale');
SELECT motion.register_cite_guard('ledger_motion_sale.covers(jsonb)', 'ledger-motion-sale');
`

// A tree with the motion feat and the graft's files, each in its order.
function motioned(files) {
  const { repo } = tree()
  const at = (p) => join(repo, 'apps/org', p)
  mkdirSync(at('feats/motion/server/drivers/pg'), { recursive: true })
  writeFileSync(at('feats/motion/feat.toml'), 'name = "motion"\n')
  writeFileSync(at('feats/motion/server/drivers/pg/001.sql'), 'CREATE SCHEMA motion;\n')
  const graft = at('grafts/ledger-motion-sale/server/drivers/pg')
  mkdirSync(graft, { recursive: true })
  writeFileSync(at('grafts/ledger-motion-sale/feat.toml'), 'name = "ledger-motion-sale"\n')
  return {
    repo,
    write: () => {
      files.forEach((text, i) => writeFileSync(join(graft, `00${i + 1}.sql`), text))
      guarded(repo, ['motion:motion:propose', 'sale:sale:bill', 'sale:sale:cite', 'sale:sale:put', 'sale:sale:void'])
    },
    // The ops listed, and no guard yet.
    empty: () => files.forEach((text, i) => writeFileSync(join(graft, `00${i + 1}.sql`), text === registered ? 'CREATE SCHEMA ledger_motion_sale;\n' : text)),
  }
}

test('a new end behind an ask guard or a cite guard is refused until written, whichever was registered first', async () => {
  for (const files of [[registered, lists], [lists, registered]]) {
    const { repo, write, empty } = motioned(files)
    try {
      empty()
      const wrote = run(repo)
      assert.equal(wrote.status, 0, wrote.stderr)
      write()
      const { flows, errors } = await read(repo)
      assert.deepEqual(errors, [])
      assert.deepEqual(flows, {
        'motion:motion:propose': { ledger: ['ledger_motion_sale.asks(jsonb)'] },
        'sale:sale:cite': { ledger: ['ledger_motion_sale.covers(jsonb)'] },
        'sale:sale:put': { ledger: ['ledger_motion_sale.asks(jsonb)'] },
        'sale:sale:void': { ledger: ['ledger_sale.voids(jsonb)'] },
      })
      const checked = run(repo, '--check')
      assert.equal(checked.status, 1)
      assert.match(checked.stderr, /motion:motion:propose binds ledger, read by ledger_motion_sale\.asks\(jsonb\), which apps\/org\/flows\.json does not name/)
      assert.match(checked.stderr, /sale:sale:put binds ledger, read by ledger_motion_sale\.asks\(jsonb\), which apps\/org\/flows\.json does not name/)
      assert.match(checked.stderr, /sale:sale:cite binds ledger, read by ledger_motion_sale\.covers\(jsonb\), which apps\/org\/flows\.json does not name/)
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  }
})

test('written, the file passes its check', () => {
  const { repo } = tree(reads)
  try {
    const wrote = run(repo)
    assert.equal(wrote.status, 0, wrote.stderr)
    assert.match(wrote.stdout, /flows: 2 ops bind 2 ends/)
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(repo, FILE), 'utf8'))), ['sale:sale:bill', 'sale:sale:void'])
    const checked = run(repo, '--check')
    assert.equal(checked.status, 0, checked.stderr)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a guard edited to read another end, the file left as it was, is refused, naming the op and the end', () => {
  const { repo, rewrite } = tree()
  try {
    assert.equal(run(repo).status, 0)
    rewrite(reads)
    const checked = run(repo, '--check')
    assert.equal(checked.status, 1)
    assert.match(checked.stderr, /sale:sale:bill binds ledger, read by ledger_sale\.bills\(jsonb\), which apps\/org\/flows\.json does not name/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('an end no guard reads now is refused', () => {
  const { repo, rewrite } = tree(reads)
  try {
    assert.equal(run(repo).status, 0)
    rewrite('')
    const checked = run(repo, '--check')
    assert.equal(checked.status, 1)
    assert.match(checked.stderr, /sale:sale:bill binds ledger in apps\/org\/flows\.json, which no guard on it reads now/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a second guard reading an end is refused until written', () => {
  const { repo, rewrite } = tree(reads)
  try {
    assert.equal(run(repo).status, 0)
    rewrite(reads, `CREATE FUNCTION ledger_sale.short(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'short' FROM ledger.lines WHERE amount < 0 $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:bill', 'ledger_sale.short(jsonb)', 'ledger-sale');
`)
    const checked = run(repo, '--check')
    assert.equal(checked.status, 1)
    assert.match(checked.stderr, /sale:sale:bill binds ledger, read by ledger_sale\.bills\(jsonb\), ledger_sale\.short\(jsonb\), which apps\/org\/flows\.json says ledger_sale\.bills\(jsonb\) read/)
    assert.equal(run(repo).status, 0)
    assert.equal(run(repo, '--check').status, 0)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a missing file is refused', () => {
  const { repo } = tree(reads)
  try {
    const checked = run(repo, '--check')
    assert.equal(checked.status, 1)
    assert.match(checked.stderr, /apps\/org\/flows\.json is missing: `cella flows` writes what the guards read/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('compare names each op and end gained, lost or read by other guards', () => {
  assert.deepEqual(compare({ a: { x: ['g'] } }, { a: { x: ['g'] } }), [])
  assert.deepEqual(compare({}, { a: { x: ['g'] } }), [`a binds x, read by g, which ${FILE} does not name`])
  assert.deepEqual(compare({ a: { x: ['g'] } }, {}), [`a binds x in ${FILE}, which no guard on it reads now`])
})

// An op registers each end it binds, and no other: an end a graft
// registers by circle_person.register_binding is its op's, read by the
// function it registers, which core's guard reads; one read by a
// function reading no feat its graft joins is refused, and so is an op
// whose guards read any of its graft's feats it registers no end of, its
// record's own among them.
function bindable(more) {
  const { repo, rewrite } = tree('', more)
  const at = (p) => join(repo, 'apps/org', p)
  mkdirSync(at('core/grafts/circle-person/server/drivers/pg'), { recursive: true })
  writeFileSync(at('core/grafts/circle-person/feat.toml'), 'name = "circle-person"\n')
  writeFileSync(at('core/grafts/circle-person/server/drivers/pg/001.sql'), 'CREATE SCHEMA circle_person;\n')
  return { repo, rewrite }
}

const end = (body) => `CREATE FUNCTION ledger_sale.end_of(sale text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC ${body} END;
SELECT circle_person.register_binding('ledger:line:bill', 'sale', 'ledger_sale.end_of(text)', 'sell', 'ledger-sale');
`

test('an end a graft registers is its op\'s end, read by the function it registers', async () => {
  const { repo } = bindable(end('SELECT s.circle FROM sale.sale s WHERE s.id = end_of.sale;'))
  try {
    const { flows, errors, registered } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(registered, [])
    assert.deepEqual(flows['ledger:line:bill'], { sale: ['ledger_sale.end_of(text)'] })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('an op registering an end its guards do not read is refused, naming the op and the end', () => {
  const { repo } = bindable(end('SELECT b.circle FROM ledger_sale.billed b WHERE b.sale = end_of.sale;'))
  try {
    const wrote = run(repo)
    assert.equal(wrote.status, 1)
    assert.match(wrote.stderr, /ledger:line:bill registers the end sale by ledger_sale\.end_of\(text\), which reads no record of a feat ledger-sale joins, so it binds none/)
    assert.match(wrote.stderr, /flows: 1 ops register ends other than those they bind/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

const posts = `INSERT INTO cella.power (op, power, amount, owner) VALUES ('ledger-sale:line:post', 'keep-books', NULL, 'ledger-sale');
CREATE FUNCTION ledger_sale.posts(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'short' FROM ledger.lines l JOIN sale.sale s ON s.id = l.id WHERE l.amount < 0 $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('ledger-sale:line:post', 'ledger_sale.posts(jsonb)', 'ledger-sale');
`

test('an op whose guards read ends it does not register is refused, naming the op and the ends, and passes once it registers both', () => {
  const { repo, rewrite } = bindable(posts)
  try {
    const wrote = run(repo)
    assert.equal(wrote.status, 1)
    assert.match(wrote.stderr, /ledger-sale:line:post binds ledger and sale, read by ledger_sale\.posts\(jsonb\), and registers no end: it registers each end it binds, its record's own among them, by circle_person\.register_binding/)
    rewrite('', posts + `CREATE FUNCTION ledger_sale.end_of(sale text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT s.circle FROM sale.sale s WHERE s.id = end_of.sale; END;
SELECT circle_person.register_binding('ledger-sale:line:post', 'sale', 'ledger_sale.end_of(text)', 'sell', 'ledger-sale');
`)
    const half = run(repo)
    assert.equal(half.status, 1)
    assert.match(half.stderr, /ledger-sale:line:post binds ledger, read by ledger_sale\.posts\(jsonb\), and registers sale/)
    rewrite('', posts + `CREATE FUNCTION ledger_sale.end_of(sale text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT s.circle FROM sale.sale s WHERE s.id = end_of.sale; END;
SELECT circle_person.register_binding('ledger-sale:line:post', 'sale', 'ledger_sale.end_of(text)', 'sell', 'ledger-sale');
CREATE FUNCTION ledger_sale.owning(line text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT l.circle FROM ledger.lines l WHERE l.id = owning.line; END;
SELECT circle_person.register_binding('ledger-sale:line:post', 'line', 'ledger_sale.owning(text)', 'keep-books', 'ledger-sale');
`)
    // Posting makes a line, so its tree lists it as judged over the circle
    // its payload names.
    writeFileSync(join(repo, OWNED), `export const named = new Map([["ledger-sale:line:post", "makes a line"]])\n`)
    const again = run(repo)
    assert.equal(again.status, 0, again.stderr)
    assert.equal(run(repo, '--check').status, 0)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a member is no end: the membership feat an op declares a member of goes unregistered, and its other ends do not', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  try {
    writeFileSync((mkdirSync(at(''), { recursive: true }), at('app.toml')), 'name = "org"\n')
    for (const [name, text] of [
      ['core/feats/circle', 'CREATE SCHEMA circle;\n'],
      ['core/grafts/circle-person', 'CREATE SCHEMA circle_person;\n'],
      ['feats/membership', 'CREATE SCHEMA membership;\nCREATE TABLE membership.member (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);\n'],
      ['feats/sale', sale],
      ['grafts/membership-sale', `CREATE SCHEMA membership_sale;
INSERT INTO cella.power (op, power, amount, owner) VALUES ('membership-sale:sale:credit', 'sell', NULL, 'membership-sale');
CREATE FUNCTION membership_sale.credits(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'no member' FROM sale.sale s JOIN membership.member m ON m.id = p->>'member' WHERE s.id = p->>'sale' $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('membership-sale:sale:credit', 'membership_sale.credits(jsonb)', 'membership-sale');
`],
    ]) {
      mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
      writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/').at(-1)}"\n`)
      writeFileSync(at(`${name}/server/drivers/pg/001.sql`), text)
    }
    const refused = await read(repo)
    assert.deepEqual(refused.errors, [])
    assert.match(refused.registered.join('\n'), /membership-sale:sale:credit binds membership and sale/)
    writeFileSync(at('grafts/membership-sale/server/drivers/pg/002.sql'), `SELECT circle_person.register_unbound('membership-sale:sale:credit', 'member', 'membership-sale');\n`)
    const member = await read(repo)
    assert.deepEqual(member.errors, [])
    assert.deepEqual(member.registered, [`membership-sale:sale:credit binds sale, read by membership_sale.credits(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    writeFileSync(at('grafts/membership-sale/server/drivers/pg/003.sql'), `CREATE FUNCTION membership_sale.owning(sale text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT s.circle FROM sale.sale s WHERE s.id = owning.sale; END;
SELECT circle_person.register_binding('membership-sale:sale:credit', 'sale', 'membership_sale.owning(text)', 'sell', 'membership-sale');
`)
    const { flows, errors, registered } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(registered, [])
    assert.deepEqual(flows['membership-sale:sale:credit'], { membership: ['membership_sale.credits(jsonb)'], sale: ['membership_sale.credits(jsonb)', 'membership_sale.owning(text)'] })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// The review found (21 Dec, thread 1): any graft's declaration of a member
// on an op left the membership unregistered, so a graft guarding a feat's
// op and naming a member stood in for another that reads the membership
// and declares none. Each graft reading it declares it, or it is an end.
test("a member is declared by the graft reading its membership: another graft's declaration on the op stands for none", async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  try {
    writeFileSync((mkdirSync(at(''), { recursive: true }), at('app.toml')), 'name = "org"\n')
    for (const [name, text] of [
      ['core/feats/circle', 'CREATE SCHEMA circle;\n'],
      ['core/grafts/circle-person', 'CREATE SCHEMA circle_person;\n'],
      ['feats/ledger', 'CREATE SCHEMA ledger;\nCREATE TABLE ledger.line (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);\n'],
      ['feats/membership', 'CREATE SCHEMA membership;\nCREATE TABLE membership.member (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);\n'],
      ['feats/sale', sale + `INSERT INTO cella.power (op, power, amount, owner) VALUES ('sale:sale:log', 'sell', NULL, 'sale');\n`],
      ['grafts/ledger-sale', `CREATE SCHEMA ledger_sale;
CREATE FUNCTION ledger_sale.logs(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'no sale' WHERE NOT EXISTS (SELECT 1 FROM sale.sale s WHERE s.id = p->>'sale') $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:log', 'ledger_sale.logs(jsonb)', 'ledger-sale');
SELECT circle_person.register_unbound('sale:sale:log', 'member', 'ledger-sale');
`],
      ['grafts/membership-sale', `CREATE SCHEMA membership_sale;
CREATE FUNCTION membership_sale.whose(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'no member' WHERE NOT EXISTS (SELECT 1 FROM membership.member m WHERE m.id = p->>'member') $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:log', 'membership_sale.whose(jsonb)', 'membership-sale');
`],
    ]) {
      mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
      writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/').at(-1)}"\n`)
      writeFileSync(at(`${name}/server/drivers/pg/001.sql`), text)
    }
    const refused = await read(repo)
    assert.deepEqual(refused.errors, [])
    assert.deepEqual(refused.registered, [`sale:sale:log binds membership, read by membership_sale.whose(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    writeFileSync(at('grafts/membership-sale/server/drivers/pg/002.sql'), `SELECT circle_person.register_unbound('sale:sale:log', 'member', 'membership-sale');\n`)
    const { flows, errors, registered } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(registered, [])
    assert.deepEqual(flows['sale:sale:log'], { membership: ['membership_sale.whose(jsonb)'] })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// A worker is a person's standing as a member is: the employment a feat's
// op its graft guards reads of the member the payload names goes
// unregistered once the graft declares that member, as timesheet's log
// does, and is refused as an end it binds while it declares none.
test('a worker is no end: the employment a guarded op declares a member of goes unregistered, and is refused while it declares none', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  try {
    writeFileSync((mkdirSync(at(''), { recursive: true }), at('app.toml')), 'name = "org"\n')
    for (const [name, text] of [
      ['core/feats/circle', 'CREATE SCHEMA circle;\n'],
      ['core/grafts/circle-person', 'CREATE SCHEMA circle_person;\n'],
      ['feats/employment', 'CREATE SCHEMA employment;\nCREATE TABLE employment.worker (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, address text PRIMARY KEY, start date NOT NULL);\n'],
      ['feats/sale', sale + `INSERT INTO cella.power (op, power, amount, owner) VALUES ('sale:sale:log', 'sell', NULL, 'sale');\n`],
      ['grafts/employment-sale', `CREATE SCHEMA employment_sale;
CREATE FUNCTION employment_sale.whose(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'not yet hired' FROM employment.worker w WHERE w.address = p->>'member' AND w.start > (p->>'day')::date $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:log', 'employment_sale.whose(jsonb)', 'employment-sale');
`],
    ]) {
      mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
      writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/').at(-1)}"\n`)
      writeFileSync(at(`${name}/server/drivers/pg/001.sql`), text)
    }
    const refused = await read(repo)
    assert.deepEqual(refused.errors, [])
    assert.deepEqual(refused.registered, [`sale:sale:log binds employment, read by employment_sale.whose(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    writeFileSync(at('grafts/employment-sale/server/drivers/pg/002.sql'), `SELECT circle_person.register_unbound('sale:sale:log', 'member', 'employment-sale');\n`)
    const { flows, errors, registered } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(registered, [])
    assert.deepEqual(flows['sale:sale:log'], { employment: ['employment_sale.whose(jsonb)'] })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// The review found (21 Dec, thread 1): a membership graft's declaration
// on an op guarded by an employment graft too left the employment
// unregistered, and the other way round. Each end is declared by the
// graft reading it, apart from the other.
test("a member's membership and a worker's employment are each declared by the graft reading it, never by the other", async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  try {
    writeFileSync((mkdirSync(at(''), { recursive: true }), at('app.toml')), 'name = "org"\n')
    for (const [name, text] of [
      ['core/feats/circle', 'CREATE SCHEMA circle;\n'],
      ['core/grafts/circle-person', 'CREATE SCHEMA circle_person;\n'],
      ['feats/employment', 'CREATE SCHEMA employment;\nCREATE TABLE employment.worker (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, address text PRIMARY KEY, start date NOT NULL);\n'],
      ['feats/membership', 'CREATE SCHEMA membership;\nCREATE TABLE membership.member (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);\n'],
      ['feats/sale', sale + `INSERT INTO cella.power (op, power, amount, owner) VALUES ('sale:sale:log', 'sell', NULL, 'sale');\n`],
      ['grafts/employment-sale', `CREATE SCHEMA employment_sale;
CREATE FUNCTION employment_sale.whose(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'not yet hired' FROM employment.worker w WHERE w.address = p->>'member' AND w.start > (p->>'day')::date $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:log', 'employment_sale.whose(jsonb)', 'employment-sale');
`],
      ['grafts/membership-sale', `CREATE SCHEMA membership_sale;
CREATE FUNCTION membership_sale.whose(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'no member' WHERE NOT EXISTS (SELECT 1 FROM membership.member m WHERE m.id = p->>'member') $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:log', 'membership_sale.whose(jsonb)', 'membership-sale');
SELECT circle_person.register_unbound('sale:sale:log', 'member', 'membership-sale');
`],
    ]) {
      mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
      writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/').at(-1)}"\n`)
      writeFileSync(at(`${name}/server/drivers/pg/001.sql`), text)
    }
    const membership = await read(repo)
    assert.deepEqual(membership.errors, [])
    assert.deepEqual(membership.registered, [`sale:sale:log binds employment, read by employment_sale.whose(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    writeFileSync(at('grafts/membership-sale/server/drivers/pg/001.sql'), `CREATE SCHEMA membership_sale;
CREATE FUNCTION membership_sale.whose(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'no member' WHERE NOT EXISTS (SELECT 1 FROM membership.member m WHERE m.id = p->>'member') $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('sale:sale:log', 'membership_sale.whose(jsonb)', 'membership-sale');
`)
    writeFileSync(at('grafts/employment-sale/server/drivers/pg/002.sql'), `SELECT circle_person.register_unbound('sale:sale:log', 'member', 'employment-sale');\n`)
    const employment = await read(repo)
    assert.deepEqual(employment.errors, [])
    assert.deepEqual(employment.registered, [`sale:sale:log binds membership, read by membership_sale.whose(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    writeFileSync(at('grafts/membership-sale/server/drivers/pg/002.sql'), `SELECT circle_person.register_unbound('sale:sale:log', 'member', 'membership-sale');\n`)
    const { flows, errors, registered } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(registered, [])
    assert.deepEqual(flows['sale:sale:log'], { employment: ['employment_sale.whose(jsonb)'], membership: ['membership_sale.whose(jsonb)'] })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// The bypass review found (20 Dec, thread 1): an expense-project op whose
// guard reads the expense and the project, registering the expense, its
// record's own, in place of the project, left the project unjudged and
// passed while one feat its guards read could go unregistered.
test('an op registering its record\'s own end in place of another it binds is refused, naming the other, and passes once it registers both', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  const sql = (name, file, text) => {
    mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
    writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/').at(-1)}"\n`)
    writeFileSync(at(`${name}/server/drivers/pg/${file}`), text)
  }
  const expense = `CREATE FUNCTION expense_project.owning(id text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT e.circle FROM expense.expense e WHERE e.id = owning.id; END;
SELECT circle_person.register_binding('expense-project:expense:rebill', 'expense', 'expense_project.owning(text)', 'claim-expense', 'expense-project');
`
  try {
    writeFileSync((mkdirSync(at(''), { recursive: true }), at('app.toml')), 'name = "org"\n')
    sql('core/feats/circle', '001.sql', 'CREATE SCHEMA circle;\n')
    sql('core/grafts/circle-person', '001.sql', 'CREATE SCHEMA circle_person;\n')
    sql('feats/expense', '001.sql', 'CREATE SCHEMA expense;\nCREATE TABLE expense.expense (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);\n')
    sql('feats/project', '001.sql', 'CREATE SCHEMA project;\nCREATE TABLE project.project (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY, archived date);\n')
    sql('grafts/expense-project', '001.sql', `CREATE SCHEMA expense_project;
INSERT INTO cella.power (op, power, amount, owner) VALUES ('expense-project:expense:rebill', 'claim-expense', NULL, 'expense-project');
CREATE FUNCTION expense_project.files(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'archived' FROM expense.expense e JOIN project.project j ON j.id = p->>'project' WHERE e.id = p->>'expense' AND j.archived IS NOT NULL $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('expense-project:expense:rebill', 'expense_project.files(jsonb)', 'expense-project');
`)
    sql('grafts/expense-project', '002.sql', expense)
    const refused = await read(repo)
    assert.deepEqual(refused.errors, [])
    assert.deepEqual(refused.registered, [`expense-project:expense:rebill binds project, read by expense_project.files(jsonb), and registers expense: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    sql('grafts/expense-project', '002.sql', expense + `CREATE FUNCTION expense_project.bound(project text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT p.circle FROM project.project p WHERE p.id = bound.project; END;
SELECT circle_person.register_binding('expense-project:expense:rebill', 'project', 'expense_project.bound(text)', 'charge-project', 'expense-project');
`)
    const { errors, registered } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(registered, [])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// A tree of the feats expense, file and project, core's circles and
// people, and the graft `name` with its files, as `files` gives them.
function joined(name, files) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  const sql = (dir, file, text) => {
    mkdirSync(at(`${dir}/server/drivers/pg`), { recursive: true })
    writeFileSync(at(`${dir}/feat.toml`), `name = "${dir.split('/').at(-1)}"\n`)
    writeFileSync(at(`${dir}/server/drivers/pg/${file}`), text)
  }
  writeFileSync((mkdirSync(at(''), { recursive: true }), at('app.toml')), 'name = "org"\n')
  sql('core/feats/circle', '001.sql', 'CREATE SCHEMA circle;\n')
  sql('core/grafts/circle-person', '001.sql', 'CREATE SCHEMA circle_person;\n')
  for (const feat of ['expense', 'file', 'project']) {
    sql(`feats/${feat}`, '001.sql', `CREATE SCHEMA ${feat};\nCREATE TABLE ${feat}.${feat} (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY, archived date);\n`)
  }
  const write = (more) => Object.entries({ ...files, ...more }).forEach(([file, text]) => sql(`grafts/${name}`, file, text))
  write({})
  return { repo, write }
}

// The bypass review found (20 Dec, thread 2): a binding counted for every
// feat its function read, whatever end it named, so one registered for
// the expense by a function reading the expense and the project passed
// while the project went unjudged.
test('a binding registers the end it names alone: one for the expense reading the project too leaves the project unregistered, and one for the project reading only the expense is refused', async () => {
  const rebill = `CREATE SCHEMA expense_project;
INSERT INTO cella.power (op, power, amount, owner) VALUES ('expense-project:expense:rebill', 'claim-expense', NULL, 'expense-project');
CREATE FUNCTION expense_project.files(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'archived' FROM expense.expense e JOIN project.project j ON j.id = p->>'project' WHERE e.id = p->>'expense' AND j.archived IS NOT NULL $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('expense-project:expense:rebill', 'expense_project.files(jsonb)', 'expense-project');
`
  const both = `CREATE FUNCTION expense_project.owning(id text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT e.circle FROM expense.expense e JOIN project.project j ON j.circle = e.circle WHERE e.id = owning.id; END;
SELECT circle_person.register_binding('expense-project:expense:rebill', 'expense', 'expense_project.owning(text)', 'claim-expense', 'expense-project');
`
  const { repo, write } = joined('expense-project', { '001.sql': rebill, '002.sql': both })
  try {
    const wide = await read(repo)
    assert.deepEqual(wide.errors, [])
    assert.deepEqual(wide.registered, [`expense-project:expense:rebill binds project, read by expense_project.files(jsonb), expense_project.owning(text), and registers expense: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    write({ '002.sql': `CREATE FUNCTION expense_project.bound(id text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT e.circle FROM expense.expense e WHERE e.id = bound.id; END;
SELECT circle_person.register_binding('expense-project:expense:rebill', 'project', 'expense_project.bound(text)', 'charge-project', 'expense-project');
` })
    const wrong = await read(repo)
    assert.deepEqual(wrong.errors, [])
    assert.match(wrong.registered.join('\n'), /expense-project:expense:rebill registers the end project by expense_project\.bound\(text\), which reads expense and no record of project, so it binds none there/)
    assert.match(wrong.registered.join('\n'), /expense-project:expense:rebill binds expense and project, read by expense_project\.bound\(text\), expense_project\.files\(jsonb\), and registers no end:/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// The gap review found (20 Dec, on a4a42b64): the check judged only a
// graft's own ops and those it registered an end of, so expense-file's
// guard on expense's capture read the receipt's file, and capture,
// registering no end, never judged upload-file over the file's circle.
test('a feat\'s op a graft guards is judged too: a capture carrying its receipt that registers no end for its file is refused, and passes once it registers it', async () => {
  const capture = `CREATE SCHEMA expense_file;
CREATE FUNCTION expense_file.attaches(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'no file' FROM expense.expense e LEFT JOIN file.file f ON f.id = p->>'file' WHERE e.id = p->>'expense' AND f.id IS NULL $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('expense:expense:capture', 'expense_file.attaches(jsonb)', 'expense-file');
`
  const { repo, write } = joined('expense-file', { '001.sql': capture })
  try {
    const refused = await read(repo)
    assert.deepEqual(refused.errors, [])
    assert.deepEqual(refused.registered, [`expense:expense:capture binds file, read by expense_file.attaches(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    guarded(repo, ['expense:expense:capture'])
    assert.deepEqual((await read(repo)).registered, [])
    write({ '002.sql': `CREATE FUNCTION expense_file.bound(file text) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT f.circle FROM file.file f WHERE f.id = bound.file; END;
SELECT circle_person.register_binding('expense:expense:capture', 'file', 'expense_file.bound(text)', 'upload-file', 'expense-file', 'files');
` })
    assert.deepEqual((await read(repo)).registered, [`expense:expense:capture is listed in ${GUARDED}, and a graft registers an end or a power for it, so it registers each end it binds: drop it from the list`])
    guarded(repo, ['expense:expense:refuse'])
    assert.deepEqual((await read(repo)).registered, [`expense:expense:refuse is listed in ${GUARDED}, and no graft guards it: drop it from the list`])
    guarded(repo, [])
    const { flows, errors, registered } = await read(repo)
    assert.deepEqual(errors, [])
    assert.deepEqual(registered, [])
    assert.deepEqual(flows['expense:expense:capture'], { file: ['expense_file.attaches(jsonb)', 'expense_file.bound(text)'] })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// The gap review found (20 Dec, on cdfd1df9): the feats' list exempted
// five grafts' own ops too, and nothing refused a graft's op on it, so a
// graft command could go unregistered silently.
test('a graft\'s own op on the feats\' list is refused; listed apart as holding no power it passes, and is refused once it holds one', async () => {
  const cast = `CREATE SCHEMA expense_project;
CREATE FUNCTION expense_project.casts(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'archived' FROM project.project j WHERE j.id = p->>'project' AND j.archived IS NOT NULL $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('expense-project:ballot:cast', 'expense_project.casts(jsonb)', 'expense-project');
`
  const { repo, write } = joined('expense-project', { '001.sql': cast })
  try {
    const unlisted = await read(repo)
    assert.deepEqual(unlisted.errors, [])
    assert.deepEqual(unlisted.registered, [`expense-project:ballot:cast binds project, read by expense_project.casts(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    guarded(repo, ['expense-project:ballot:cast'])
    assert.deepEqual((await read(repo)).registered, [
      `expense-project:ballot:cast binds project, read by expense_project.casts(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`,
      `expense-project:ballot:cast is listed in ${GUARDED} with the feats' ops, and it is a graft's own: register each end it binds by circle_person.register_binding, or, where it holds no power of its own, list it in unpowered with why`,
    ])
    guarded(repo, [], ['expense-project:ballot:cast'])
    assert.deepEqual((await read(repo)).registered, [])
    write({ '002.sql': `INSERT INTO cella.power (op, power, amount, owner) VALUES ('expense-project:ballot:cast', 'vote', NULL, 'expense-project');\n` })
    assert.deepEqual((await read(repo)).registered, [
      `expense-project:ballot:cast binds project, read by expense_project.casts(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`,
      `expense-project:ballot:cast is listed in ${GUARDED} as unpowered, and it holds a power, so core's guard judges each end it registers: register each end it binds and drop it from the list`,
    ])
    guarded(repo, [], ['expense:expense:capture'])
    assert.match((await read(repo)).registered.join('\n'), /expense:expense:capture is listed in tools\/guarded\.mjs as unpowered, and it is a feat's op no motion carries out, not a graft's own/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// An op a motion carries out reads that motion as its authority, as every
// op reads the circles and the people, and binds no end by it; each other
// end its guards read it registers, and an op no motion carries out binds
// a motion it reads (architecture/grafts.md, "Permission propagation").
test('an op a motion carries out binds no end by reading that motion: one reading only it registers none, one reading another end too is refused naming it, and an op no motion carries out is refused naming the motion', async () => {
  const carries = (body) => `CREATE SCHEMA expense_file_motion;
SELECT motion.register_cite('expense:expense:approve', 'approve-expense', 'expense-file-motion');
CREATE FUNCTION expense_file_motion.approves(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ ${body} $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('expense:expense:approve', 'expense_file_motion.approves(jsonb)', 'expense-file-motion');
`
  const motion = "SELECT 'not carried' FROM motion.motion m WHERE m.id = p->>'motion' AND m.carried IS NULL"
  const { repo, write } = joined('expense-file-motion', { '001.sql': carries(motion) })
  try {
    mkdirSync(join(repo, 'apps/org/feats/motion/server/drivers/pg'), { recursive: true })
    writeFileSync(join(repo, 'apps/org/feats/motion/feat.toml'), 'name = "motion"\n')
    writeFileSync(join(repo, 'apps/org/feats/motion/server/drivers/pg/001.sql'), 'CREATE SCHEMA motion;\nCREATE TABLE motion.motion (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY, carried date);\n')
    const only = await read(repo)
    assert.deepEqual(only.errors, [])
    assert.deepEqual(only.registered, [])
    assert.equal(only.flows['expense:expense:approve'], undefined)
    write({ '001.sql': carries(`${motion} UNION ALL SELECT 'no file' FROM file.file f WHERE f.id = p->>'file' AND f.archived IS NOT NULL`) })
    const more = await read(repo)
    assert.deepEqual(more.errors, [])
    assert.deepEqual(more.flows['expense:expense:approve'], { file: ['expense_file_motion.approves(jsonb)'] })
    assert.deepEqual(more.registered, [`expense:expense:approve binds file, read by expense_file_motion.approves(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
    write({ '001.sql': carries(motion).replace("SELECT motion.register_cite('expense:expense:approve', 'approve-expense', 'expense-file-motion');\n", '') })
    const uncarried = await read(repo)
    assert.deepEqual(uncarried.errors, [])
    assert.deepEqual(uncarried.registered, [`expense:expense:approve binds motion, read by expense_file_motion.approves(jsonb), and registers no end: it registers each end it binds, its record's own among them, by circle_person.register_binding, with the power that end's feat names`])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

// The operator's pick, applied 22 Dec 14:00 CET: the motion is the whole
// authority of an op it carries out, so a feat's op a motion carries out
// that holds no power of its own is listed apart with the grafts' own.
test('a feat\'s op a motion carries out, holding no power, passes listed apart, and is refused there once no motion carries it out and once it holds a power', async () => {
  const cite = "SELECT motion.register_cite('expense:expense:approve', 'approve-expense', 'expense-file-motion');\n"
  const approve = `CREATE SCHEMA expense_file_motion;
${cite}CREATE FUNCTION expense_file_motion.approves(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'not carried' FROM motion.motion m WHERE m.id = p->>'motion' AND m.carried IS NULL UNION ALL SELECT 'no file' FROM file.file f WHERE f.id = p->>'file' AND f.archived IS NOT NULL $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('expense:expense:approve', 'expense_file_motion.approves(jsonb)', 'expense-file-motion');
`
  const { repo, write } = joined('expense-file-motion', { '001.sql': approve })
  try {
    mkdirSync(join(repo, 'apps/org/feats/motion/server/drivers/pg'), { recursive: true })
    writeFileSync(join(repo, 'apps/org/feats/motion/feat.toml'), 'name = "motion"\n')
    writeFileSync(join(repo, 'apps/org/feats/motion/server/drivers/pg/001.sql'), 'CREATE SCHEMA motion;\nCREATE TABLE motion.motion (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY, carried date);\n')
    guarded(repo, [], ['expense:expense:approve'])
    const apart = await read(repo)
    assert.deepEqual(apart.errors, [])
    assert.deepEqual(apart.registered, [])
    assert.deepEqual(apart.flows['expense:expense:approve'], { file: ['expense_file_motion.approves(jsonb)'] })
    write({ '001.sql': approve.replace(cite, '') })
    assert.deepEqual((await read(repo)).registered, [`expense:expense:approve is listed in ${GUARDED} as unpowered, and it is a feat's op no motion carries out, not a graft's own: list it with the feats' ops, or register each end it binds`])
    write({ '001.sql': approve })
    writeFileSync(join(repo, 'apps/org/feats/expense/server/drivers/pg/002.sql'), "INSERT INTO cella.power (op, power, amount, owner) VALUES ('expense:expense:approve', 'approve-expense', NULL, 'expense');\n")
    assert.deepEqual((await read(repo)).registered, [`expense:expense:approve is listed in ${GUARDED} as unpowered, and it holds a power, so core's guard judges each end it registers: register each end it binds and drop it from the list`])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('the tree\'s own ops register each end they bind, and no other', async () => {
  const { errors, registered } = await read(new URL('../..', import.meta.url).pathname)
  assert.deepEqual(errors, [])
  assert.deepEqual(registered, [])
})
