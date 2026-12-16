// A command's binding is derived from what its guards read: an op's ends
// are the feats whose relations its guards read, through the functions
// they call by name, but the op's own slice, the circles and the people;
// `cella flows` writes them to apps/org/flows.json, and `cella check
// flows` refuses one that differs (architecture.md, "Permission propagation").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compare, FILE, read } from '../flows.mjs'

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

// A throwaway tree: feats ledger and sale, the graft joining them, and
// core's circles, which a guard reads to judge authority.
function tree(body = '', more = '') {
  const repo = mkdtempSync(join(tmpdir(), 'cella-flows-'))
  const at = (p) => join(repo, 'apps/org', p)
  mkdirSync(at('core/feats/circle'), { recursive: true })
  writeFileSync(at('feat.toml'), 'name = "org"\n')
  const sql = (name, text) => {
    mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
    mkdirSync(at(`${name}/server/api`), { recursive: true })
    writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/')[1]}"\n`)
    writeFileSync(at(`${name}/server/drivers/pg/001.sql`), text)
  }
  sql('feats/ledger', ledger)
  sql('feats/sale', sale)
  sql('grafts/ledger-sale', graft(body, more))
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
    write: () => files.forEach((text, i) => writeFileSync(join(graft, `00${i + 1}.sql`), text)),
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
