// The SQL check's read path: a graft reads a feat it joins only through
// the feat's published queries, never its tables, and a guard that must
// judge the whole through the feat's guard query, read in a guard the
// graft registers and granted to cella_guards alone, and its contributions
// through the feat's contributions, with no list of exceptions
// (architecture/grafts.md, "Permission propagation").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkSql, joined, unshared } from '../sql-check.mjs'

const feat = (guardQuery = '') => `CREATE SCHEMA ledger;
CREATE TABLE ledger.line (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY, amount bigint, person text);
CREATE VIEW ledger.lines WITH (security_invoker = true) AS SELECT circle, id, amount FROM ledger.line;
COMMENT ON VIEW ledger.lines IS 'query: the lines';
GRANT SELECT ON ledger.lines TO cella_app;
${guardQuery}`

const whole = `CREATE VIEW ledger.whole AS SELECT id, amount FROM ledger.line;
COMMENT ON VIEW ledger.whole IS 'guard query: every line, for a guard that judges the whole';
`

const sale = `CREATE SCHEMA sale;
CREATE TABLE sale.sale (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);
`

// The check's errors and the read path's, over a feat ledger publishing
// `ledger.lines`, a feat sale, and the graft ledger-sale joining them;
// `contracts`, each owner's analytical contract by its folder, the
// ledger's published views `ledger.totals`; `server`, the graft's
// TypeScript, each source by its path in its `server/`.
async function check(ledger, graft, contracts = {}, server = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-joined-'))
  try {
    const at = (p) => join(repo, 'apps/org', p)
    for (const [name, sql] of [['feats/ledger', ledger], ['feats/sale', sale], ['grafts/ledger-sale', graft]]) {
      mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
      mkdirSync(at(`${name}/server/api`), { recursive: true })
      writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/')[1]}"\n`)
      writeFileSync(at(`${name}/server/drivers/pg/001.sql`), sql)
      if (contracts[name]) {
        writeFileSync(at(`${name}/server/drivers/pg/analytics.sql`), contracts[name])
      }
    }
    for (const [path, ts] of Object.entries(server)) {
      mkdirSync(join(at('grafts/ledger-sale/server'), path, '..'), { recursive: true })
      writeFileSync(join(at('grafts/ledger-sale/server'), path), ts)
    }
    writeFileSync(at('app.toml'), 'name = "org"\n')
    writeFileSync(at('feats/ledger/server/api/contract.ts'), `export const queries = { lines: { view: 'ledger.lines', by: [], columns: ['id'], order: [] }, totals: { view: 'ledger.totals', published: true, by: [], columns: ['id', 'amount'], order: [] } }\n`)
    const found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [], foreign: [] }
    const errors = await checkSql(repo, ['apps/org'], new Set(['cella', 'ledger', 'sale', 'ledger_sale', 'circle']), found)
    return [...errors, ...unshared(found), ...joined(found)].join('\n')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const graft = (body) => `CREATE SCHEMA ledger_sale;
CREATE TABLE ledger_sale.billed (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, line text, sale text);
${body}`

test('a graft reading a feat it joins through its published query passes', async () => {
  const errors = await check(feat(), graft(`CREATE VIEW ledger_sale.lines WITH (security_invoker = true) AS SELECT b.sale, l.amount FROM ledger_sale.billed b JOIN ledger.lines l ON l.id = b.line;
`))
  assert.doesNotMatch(errors, /ledger\.lines|a table of/)
})

test('a graft reading a joined feat\'s table is refused, naming the published queries', async () => {
  const errors = await check(feat(), graft(`CREATE VIEW ledger_sale.lines WITH (security_invoker = true) AS SELECT b.sale, l.amount FROM ledger_sale.billed b JOIN ledger.line l ON l.id = b.line;
CREATE FUNCTION ledger_sale.sales() RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT count(*) FROM sale.sale $$;
`))
  assert.match(errors, /ledger-sale reads ledger\.line, a table of ledger, which it joins: a graft reads a feat only through its published queries, ledger\.lines/)
  assert.match(errors, /ledger-sale reads sale\.sale, a table of sale, which it joins: a graft reads a feat only through its published queries, none of which sale declares yet/)
})

test('a graft reading a joined feat\'s table is refused with nothing listed, naming its guard query', async () => {
  const errors = await check(feat(`${whole}GRANT SELECT ON ledger.whole TO cella_guards;
`), graft(`CREATE FUNCTION ledger_sale.billed() RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT sum(amount) FROM ledger.line $$;
`))
  assert.match(errors, /ledger-sale reads ledger\.line, a table of ledger, which it joins: a graft reads a feat only through its published queries, ledger\.lines, ledger\.totals, and in a guard through its guard query, ledger\.whole/)
  assert.doesNotMatch(errors, /pending|tools\/joined/)
})

// A graft's analytical contract reads as its owner, and Postgres reads a
// reader's query nested in it as cella_analytics, so it reads a feat it
// joins through the feat's own contract, never its tables
// (architecture/sql.md, "Analytical contracts").
const totals = `CREATE VIEW ledger.totals AS SELECT l.id, sum(l.amount)::bigint AS amount FROM ledger.line l GROUP BY l.id;
COMMENT ON VIEW ledger.totals IS 'audience: shared by id';
`

test('a graft\'s analytical contract reading a joined feat\'s table is refused, and one reading its contract passes', async () => {
  const through = await check(feat(), graft(''), {
    'feats/ledger': totals,
    'grafts/ledger-sale': `CREATE VIEW ledger_sale.billed_totals AS SELECT b.sale, sum(t.amount)::bigint AS amount FROM ledger_sale.billed b JOIN ledger.totals t ON t.id = b.line GROUP BY b.sale;
COMMENT ON VIEW ledger_sale.billed_totals IS 'audience: shared by sale';
`,
  })
  assert.doesNotMatch(through, /ledger\.totals|a table of/)
  const errors = await check(feat(), graft(''), {
    'feats/ledger': totals,
    'grafts/ledger-sale': `CREATE VIEW ledger_sale.billed_totals AS SELECT b.sale, sum(l.amount)::bigint AS amount FROM ledger_sale.billed b JOIN ledger.line l ON l.id = b.line GROUP BY b.sale;
COMMENT ON VIEW ledger_sale.billed_totals IS 'audience: shared by sale';
`,
  })
  assert.match(errors, /analytics\.sql: ledger-sale reads ledger\.line, a table of ledger, which it joins: a graft reads a feat only through its published queries, ledger\.lines, ledger\.totals/)
})

// The ledger's totals counted, each person's part of them its
// contributions, which only the port reads.
const counted = `${totals}CREATE VIEW ledger.totals_contributions AS SELECT l.id, l.person, l.circle, sum(l.amount)::bigint AS amount FROM ledger.line l GROUP BY l.id, l.person, l.circle;
COMMENT ON VIEW ledger.totals_contributions IS 'audience: contributions to ledger.totals, read by ledger; floor 5 contributors, largest 50%, two 80%';
`

test('a graft\'s contributions reading a joined feat\'s contributions pass, and a view of its contract that is no contributions reading them is refused', async () => {
  const shared = `CREATE VIEW ledger_sale.billed_totals AS SELECT b.sale, sum(t.amount)::bigint AS amount FROM ledger_sale.billed b JOIN ledger.totals t ON t.id = b.line GROUP BY b.sale;
COMMENT ON VIEW ledger_sale.billed_totals IS 'audience: shared by sale';
`
  const parts = await check(feat(), graft(''), {
    'feats/ledger': counted,
    'grafts/ledger-sale': `${shared}CREATE VIEW ledger_sale.billed_totals_contributions AS SELECT b.sale, c.person, c.circle, sum(c.amount)::bigint AS amount FROM ledger_sale.billed b JOIN ledger.totals_contributions c ON c.id = b.line GROUP BY b.sale, c.person, c.circle;
COMMENT ON VIEW ledger_sale.billed_totals_contributions IS 'audience: contributions to ledger_sale.billed_totals, read by ledger; floor 5 contributors, largest 50%, two 80%; drawing on ledger.totals_contributions';
`,
  })
  assert.doesNotMatch(parts, /reads ledger\.totals_contributions/)
  const errors = await check(feat(), graft(''), {
    'feats/ledger': counted,
    'grafts/ledger-sale': `CREATE VIEW ledger_sale.billed_totals AS SELECT b.sale, sum(c.amount)::bigint AS amount FROM ledger_sale.billed b JOIN ledger.totals_contributions c ON c.id = b.line GROUP BY b.sale;
COMMENT ON VIEW ledger_sale.billed_totals IS 'audience: shared by sale';
`,
  })
  assert.match(errors, /analytics\.sql: ledger-sale reads ledger\.totals_contributions, a table of ledger, which it joins/)
})


test('a guard query read in a guard the graft registers passes', async () => {
  const errors = await check(feat(`${whole}GRANT SELECT ON ledger.whole TO cella_guards;
`), graft(`CREATE FUNCTION ledger_sale.bounded(p jsonb) RETURNS text LANGUAGE sql STABLE AS $$ SELECT CASE WHEN (SELECT sum(amount) FROM ledger.whole) > 100 THEN 'over the bound' END $$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('ledger-sale:billed:add', 'ledger_sale.bounded(jsonb)', 'ledger-sale');
`))
  assert.doesNotMatch(errors, /guard query|ledger\.whole/)
})

test('a guard query read outside a guard is refused', async () => {
  const errors = await check(feat(`${whole}GRANT SELECT ON ledger.whole TO cella_guards;
`), graft(`CREATE VIEW ledger_sale.whole WITH (security_invoker = true) AS SELECT id FROM ledger.whole;
CREATE FUNCTION ledger_sale.total() RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT sum(amount) FROM ledger.whole $$;
`))
  assert.match(errors, /ledger-sale reads ledger\.whole, ledger's guard query, outside a function: only a guard reads a guard query/)
  assert.match(errors, /ledger-sale reads ledger\.whole, ledger's guard query, in ledger_sale\.total, which it registers as no guard/)
})

test('a guard query reads as its owner, granted to cella_guards alone', async () => {
  assert.doesNotMatch(await check(feat(`GRANT SELECT ON ALL TABLES IN SCHEMA ledger TO cella_app;
${whole}GRANT SELECT ON ledger.whole TO cella_guards;
`), graft('')), /guard query|reads as its owner/)
  const errors = await check(feat(`${whole}GRANT SELECT ON ledger.whole TO cella_guards, cella_app;
GRANT SELECT ON ALL TABLES IN SCHEMA ledger TO PUBLIC;
`), graft(''))
  assert.match(errors, /grants ledger\.whole, a guard query, to cella_app: a guard query reads past every row-level policy, and only cella_guards may read it/)
  assert.match(errors, /grants ledger\.whole, a guard query, to PUBLIC/)
})

test('a guard query cella_guards cannot read is refused: granted nothing, granted before it was made, or revoked since', async () => {
  for (const grants of [
    '',
    'GRANT INSERT ON ledger.whole TO cella_guards;\n',
    'GRANT SELECT ON ledger.whole TO cella_guards;\nREVOKE SELECT ON ledger.whole FROM cella_guards;\n',
    'GRANT SELECT ON ledger.whole TO cella_guards;\nREVOKE ALL ON ALL TABLES IN SCHEMA ledger FROM cella_guards;\n',
  ]) {
    assert.match(await check(feat(`${whole}${grants}`), graft('')), /ledger\.whole is a guard query cella_guards cannot read, granted no SELECT or revoked since: grant SELECT on it to cella_guards, and to no one else/, grants)
  }
  const before = `GRANT SELECT ON ALL TABLES IN SCHEMA ledger TO cella_guards;\n${whole}`
  assert.match(await check(feat(before), graft('')), /ledger\.whole is a guard query cella_guards cannot read/)
  assert.doesNotMatch(await check(feat(`${whole}GRANT SELECT ON ALL TABLES IN SCHEMA ledger TO cella_guards;\nREVOKE GRANT OPTION FOR SELECT ON ledger.whole FROM cella_guards;\n`), graft('')), /cannot read/)
})

test('a guard query that reads as its reader is refused', async () => {
  const grant = 'GRANT SELECT ON ledger.whole TO cella_guards;\n'
  const invoker = `CREATE VIEW ledger.whole WITH (security_invoker = true) AS SELECT id, amount FROM ledger.line;
COMMENT ON VIEW ledger.whole IS 'guard query: every line, for a guard that judges the whole';
`
  const refused = /ledger\.whole is a guard query and reads as its reader, through every row-level policy: a guard query reads the whole a guard judges, as its owner/
  assert.match(await check(feat(`${invoker}${grant}`), graft('')), refused)
  assert.match(await check(feat(`${whole}ALTER VIEW ledger.whole SET (security_invoker = true);\n${grant}`), graft('')), refused)
  assert.doesNotMatch(await check(feat(`${whole}${grant}`), graft('')), refused)
})

// A graft's server TypeScript, its drivers and its api, sends SQL the
// migrations never hold: each literal is read as its .sql files are, by
// file and line, but its tests'.
test('a graft\'s driver or api reading a joined feat\'s table is refused by file and line, and one reading its published query passes', async () => {
  const through = await check(feat(), graft(''), {}, {
    'drivers/pg/billed.ts': `import type { Db } from '@cella/org-db'

const by = \`current_setting('cella.actor') AS actor\`

export async function billed(db: Db, sale: string) {
  return db.query(\`SELECT l.id, l.amount, \${by} FROM ledger_sale.billed b JOIN ledger.lines l ON l.id = b.line WHERE b.sale = $1\`, [sale])
}
`,
    'drivers/pg/_tests/billed.test.ts': "const rows = 'SELECT * FROM ledger.line'\n",
    'drivers/pg/billed.test.ts': "const rows = 'SELECT * FROM sale.sale'\n",
  })
  assert.doesNotMatch(through, /ledger\.lines|a table of/)
  const errors = await check(feat(), graft(''), {}, {
    'drivers/pg/billed.ts': `import type { Db } from '@cella/org-db'

export async function billed(db: Db, sale: string) {
  return db.query(
    \`SELECT l.id, l.amount FROM ledger_sale.billed b
     JOIN ledger.line l ON l.id = b.line WHERE b.sale = $1\`,
    [sale],
  )
}

export async function sales(db: Db, filter: string) {
  return db.query(\`SELECT s.id FROM sale.sale s \${filter}\`)
}
`,
    'api/imports.ts': "export const read = (db) => db.query('SELECT id FROM ledger.line WHERE amount > 0')\n",
  })
  assert.match(errors, /grafts\/ledger-sale\/server\/drivers\/pg\/billed\.ts:5: ledger-sale reads ledger\.line, a table of ledger, which it joins: a graft reads a feat only through its published queries, ledger\.lines/)
  assert.match(errors, /grafts\/ledger-sale\/server\/drivers\/pg\/billed\.ts:12: ledger-sale reads sale\.sale, a table of sale, which it joins/)
  assert.match(errors, /grafts\/ledger-sale\/server\/api\/imports\.ts:1: ledger-sale reads ledger\.line, a table of ledger, which it joins/)
})

// A span naming a relation reads as the constant its file binds it to,
// in the nearest scope declaring its name, a choice as each of its
// strings; one naming a value no constant binds builds the relation at
// run time, which no check reads, and is refused, but in a schema no feat
// it joins owns.
test('a graft\'s driver interpolating a joined feat\'s table is refused, by the table a constant binds and as built at run time where none does', async () => {
  const errors = await check(feat(), graft(''), {}, {
    'drivers/pg/billed.ts': `import type { Db } from '@cella/org-db'

const table = 'ledger.line'
const tables = { lines: 'ledger.line' } as const

export async function billed(db: Db) {
  return db.query(\`SELECT * FROM \${table}\`)
}

export async function chosen(db: Db, paid: boolean) {
  const source = paid ? 'ledger_sale.billed' : 'ledger.line'
  return db.query(\`SELECT b.line FROM ledger_sale.billed b JOIN \${tables.lines} l ON l.id = b.line, \${source} s\`)
}

export async function built(db: Db, name: string) {
  return db.query(\`SELECT * FROM \${name}\`)
}

export async function schema(db: Db, name: string) {
  return db.query(\`SELECT * FROM ledger.\${name} WITH ORDINALITY\`)
}

export async function shadowed(db: Db, table: string) {
  return db.query('SELECT * FROM ' + table)
}
`,
  })
  assert.match(errors, /billed\.ts:7: ledger-sale reads ledger\.line, a table of ledger, which it joins/)
  assert.match(errors, /billed\.ts:12: ledger-sale reads ledger\.line, a table of ledger, which it joins/)
  assert.match(errors, /billed\.ts:16: ledger-sale reads \$1, a relation its TypeScript builds at run time, which no check reads/)
  assert.match(errors, /billed\.ts:20: ledger-sale reads ledger\.\$1, a relation its TypeScript builds at run time/)
  assert.match(errors, /billed\.ts:24: ledger-sale reads \$1, a relation its TypeScript builds at run time/)
  const through = await check(feat(), graft(''), {}, {
    'drivers/pg/billed.ts': `import type { Db } from '@cella/org-db'

const own = 'ledger_sale.billed'
const lines = { view: 'ledger.lines' }
const said = (c: { from: string; to: string }) => \`from \${c.from} to \${c.to}, and so on\`

export async function billed(db: Db, column: string, name: string) {
  await db.query(\`SELECT \${column} FROM \${own} b JOIN \${lines.view} l ON l.id = b.line\`)
  return db.query(\`SELECT * FROM ledger_sale.\${name}\`)
}
`,
  })
  assert.doesNotMatch(through, /a table of|builds at run time/)
})

// A joined feat's function that reads its tables is a read of them: a
// graft calls one only where the feat publishes it, as a query reading as
// its caller or as a share it declares; its writes, and a function that
// reads none of its tables, it calls freely.
const functions = `CREATE FUNCTION ledger.balance(id text) RETURNS bigint LANGUAGE sql STABLE RETURN (SELECT amount FROM ledger.line WHERE line.id = balance.id);
CREATE FUNCTION ledger.doubled(id text) RETURNS bigint LANGUAGE sql STABLE RETURN ledger.balance(id) * 2;
CREATE FUNCTION ledger.post(id text, amount bigint) RETURNS void LANGUAGE sql BEGIN ATOMIC INSERT INTO ledger.line (id, amount) VALUES (post.id, post.amount); END;
CREATE FUNCTION ledger.code(id text) RETURNS text LANGUAGE sql IMMUTABLE RETURN upper(id);
`
const calling = (fn) => graft(`CREATE FUNCTION ledger_sale.check(line text) RETURNS boolean LANGUAGE sql STABLE RETURN ${fn}(line) > 0;
`)

test('a graft calling a joined feat\'s function that reads its table is refused by file and line, and one the feat publishes passes', async () => {
  const refused = await check(feat(functions), calling('ledger.balance'), {}, {
    'drivers/pg/billed.ts': `import type { Db } from '@cella/org-db'

export async function billed(db: Db, line: string, filter: string) {
  await db.query('SELECT ledger.balance($1) AS b', [line])
  return db.query(\`SELECT ledger.doubled(b.line) FROM ledger_sale.billed b \${filter}\`)
}
`,
  })
  assert.match(refused, /grafts\/ledger-sale\/server\/drivers\/pg\/001\.sql: ledger-sale calls ledger\.balance, a function of ledger, which it joins, reading ledger\.line: a graft reads a feat only through its published queries, ledger\.lines, ledger\.totals; read one, or publish the function as ledger's query, COMMENT ON FUNCTION ledger\.balance\(text\) IS 'query: <what it reads>'/)
  assert.match(refused, /billed\.ts:4: ledger-sale calls ledger\.balance, a function of ledger, which it joins, reading ledger\.line/)
  assert.match(refused, /billed\.ts:5: ledger-sale calls ledger\.doubled, a function of ledger, which it joins, reading ledger\.line/)

  for (const published of [
    "COMMENT ON FUNCTION ledger.balance(text) IS 'query: a line''s amount';\n",
    "ALTER FUNCTION ledger.balance(text) SECURITY DEFINER;\nCOMMENT ON FUNCTION ledger.balance(text) IS 'audience: shared by id: a line''s amount';\n",
  ]) {
    assert.doesNotMatch(await check(feat(`${functions}${published}`), calling('ledger.balance')), /calls ledger\.balance/, published)
  }
  const owner = await check(feat(`${functions}ALTER FUNCTION ledger.balance(text) SECURITY DEFINER;\nCOMMENT ON FUNCTION ledger.balance(text) IS 'query: a line''s amount';\n`), calling('ledger.balance'))
  assert.match(owner, /ledger\.balance is a query and runs as its owner, past every row-level policy: a query reads as its caller/)

  for (const free of ['ledger.post', 'ledger.code']) {
    assert.doesNotMatch(await check(feat(functions), graft(`CREATE FUNCTION ledger_sale.go(line text) RETURNS text LANGUAGE sql VOLATILE RETURN ${free}(line${free === 'ledger.post' ? ', 1' : ''})::text;
`)), /calls ledger\./, free)
  }
})

// The check cannot tell which overload a call resolves to, so a name is
// judged by each: one overload's write lets no other overload's read
// through, called by the graft or by another of the feat's functions.
test('a graft calling a joined feat\'s function is refused where any overload reads its table and writes none', async () => {
  const overloaded = `${functions}CREATE FUNCTION ledger.balance(n integer) RETURNS bigint LANGUAGE sql VOLATILE BEGIN ATOMIC INSERT INTO ledger.line (id, amount) VALUES (n::text, 0) RETURNING amount; END;
`
  const refused = await check(feat(overloaded), calling('ledger.balance'))
  assert.match(refused, /ledger-sale calls ledger\.balance, a function of ledger, which it joins, reading ledger\.line: .*COMMENT ON FUNCTION ledger\.balance\(text\) IS 'query: <what it reads>'/)
  assert.match(await check(feat(overloaded), calling('ledger.doubled')), /ledger-sale calls ledger\.doubled, a function of ledger, which it joins, reading ledger\.line/)

  const writers = `${functions.replace(/CREATE FUNCTION ledger\.balance\(id text\)[^\n]*\n/, '')}CREATE FUNCTION ledger.balance(n integer) RETURNS bigint LANGUAGE sql VOLATILE BEGIN ATOMIC INSERT INTO ledger.line (id, amount) VALUES (n::text, 0) RETURNING amount; END;
CREATE FUNCTION ledger.balance(id text) RETURNS bigint LANGUAGE sql VOLATILE BEGIN ATOMIC UPDATE ledger.line SET amount = 0 WHERE line.id = balance.id RETURNING amount; END;
`
  assert.doesNotMatch(await check(feat(writers), calling('ledger.balance')), /calls ledger\.balance/)
  assert.doesNotMatch(await check(feat(writers), calling('ledger.doubled')), /calls ledger\.doubled/)
})

// Only a function that writes the feat's tables itself is its write: one
// that reads them and calls a write of the feat's, directly or through
// another of its functions, still reads them, called by the graft or
// through another of the feat's functions.
test('a graft calling a joined feat\'s function that reads its table and calls a write is refused', async () => {
  const touching = `${functions}CREATE FUNCTION ledger.relay(id text) RETURNS void LANGUAGE sql VOLATILE BEGIN ATOMIC SELECT ledger.post(id, 0); END;
CREATE FUNCTION ledger.touched(id text) RETURNS bigint LANGUAGE sql VOLATILE BEGIN ATOMIC SELECT ledger.post(id, 0); SELECT amount FROM ledger.line WHERE line.id = touched.id; END;
CREATE FUNCTION ledger.relayed(id text) RETURNS bigint LANGUAGE sql VOLATILE BEGIN ATOMIC SELECT ledger.relay(id); SELECT amount FROM ledger.line WHERE line.id = relayed.id; END;
CREATE FUNCTION ledger.outer(id text) RETURNS bigint LANGUAGE sql VOLATILE RETURN ledger.touched(id);
`
  for (const fn of ['ledger.touched', 'ledger.relayed', 'ledger.outer']) {
    assert.match(await check(feat(touching), calling(fn)), new RegExp(`ledger-sale calls ${fn.replace('.', '\\.')}, a function of ledger, which it joins, reading ledger\\.line`), fn)
  }
  assert.doesNotMatch(await check(feat(touching), calling('ledger.relay')), /calls ledger\.relay/)
})

// SQL a feat's function runs by EXECUTE is read: a literal as the SQL it
// is, by EXECUTE, RETURN QUERY EXECUTE, FOR … IN EXECUTE or OPEN … FOR
// EXECUTE, and SQL it builds at run time, which no check reads, as a read
// of the feat's tables, called by the graft or through another of the
// feat's functions, but where the function writes the feat's tables or
// the feat publishes it.
test('a graft calling a joined feat\'s function that reads its table by EXECUTE is refused', async () => {
  const body = (sql) => `CREATE FUNCTION ledger.hidden() RETURNS SETOF bigint LANGUAGE plpgsql STABLE AS $$
DECLARE n bigint; c refcursor;
BEGIN
  ${sql}
  RETURN;
END $$;
CREATE FUNCTION ledger.around() RETURNS bigint LANGUAGE sql STABLE RETURN (SELECT ledger.hidden() LIMIT 1);
`
  const call = graft(`CREATE FUNCTION ledger_sale.check() RETURNS boolean LANGUAGE sql STABLE RETURN (SELECT ledger.hidden() LIMIT 1) > 0;
`)
  for (const sql of [
    "EXECUTE 'SELECT count(*) FROM ledger.line' INTO n;",
    "RETURN QUERY EXECUTE 'SELECT amount FROM ledger.line';",
    "FOR n IN EXECUTE 'SELECT amount FROM ledger.line' LOOP END LOOP;",
    "OPEN c FOR EXECUTE 'SELECT amount FROM ledger.line';",
  ]) {
    assert.match(await check(feat(body(sql)), call), /ledger-sale calls ledger\.hidden, a function of ledger, which it joins, reading ledger\.line: a graft reads a feat only through its published queries/, sql)
  }
  for (const sql of [
    "EXECUTE format('SELECT count(*) FROM %I.line', 'ledger') INTO n;",
    "EXECUTE 'SELECT count(*) FROM ' || 'ledger.line' INTO n;",
    "RETURN QUERY EXECUTE format('SELECT amount FROM %s', 'ledger.line');",
  ]) {
    assert.match(await check(feat(body(sql)), call), /ledger-sale calls ledger\.hidden, a function of ledger, which it joins, reading SQL ledger\.hidden builds at run time, which no check reads/, sql)
    assert.match(await check(feat(body(sql)), graft(`CREATE FUNCTION ledger_sale.check() RETURNS boolean LANGUAGE sql STABLE RETURN ledger.around() > 0;
`)), /ledger-sale calls ledger\.around, a function of ledger, which it joins, reading SQL ledger\.hidden builds at run time/, sql)
  }
  const dynamic = body("EXECUTE format('SELECT count(*) FROM %I.line', 'ledger') INTO n;")
  assert.doesNotMatch(await check(feat(`${dynamic}COMMENT ON FUNCTION ledger.hidden() IS 'query: the lines'' amounts';\n`), call), /calls ledger\.hidden/)
  assert.doesNotMatch(await check(feat(body("EXECUTE 'SELECT 1' INTO n;")), call), /calls ledger\.hidden/)
  assert.doesNotMatch(await check(feat(body("EXECUTE format('SELECT count(*) FROM %I.line', 'ledger') INTO n; INSERT INTO ledger.line (id, amount) VALUES ('x', n);").replace('STABLE AS', 'VOLATILE AS')), call), /calls ledger\.hidden/)
})

// A function a graft's TypeScript calls by a span reads as the constant
// its file binds it to, and one whose name it builds at run time is
// refused, but in a schema no feat it joins owns.
test('a graft\'s driver calling a joined feat\'s function by a span is refused, by the function a constant binds and as built at run time where none does', async () => {
  const errors = await check(feat(functions), graft(''), {}, {
    'drivers/pg/billed.ts': `import type { Db } from '@cella/org-db'

const balance = 'ledger.balance'

export async function billed(db: Db, id: string) {
  return db.query(\`SELECT \${balance}($1)\`, [id])
}

export async function built(db: Db, fn: string, id: string) {
  return db.query(\`SELECT ledger.\${fn}($1)\`, [id])
}
`,
  })
  assert.match(errors, /billed\.ts:6: ledger-sale calls ledger\.balance, a function of ledger, which it joins/)
  assert.match(errors, /billed\.ts:10: ledger-sale calls ledger\.\$1, a function its TypeScript builds at run time, which no check reads/)
  const through = await check(feat(functions), graft(''), {}, {
    'drivers/pg/billed.ts': `import type { Db } from '@cella/org-db'

export async function billed(db: Db, fn: string, id: string, n: number, m: number) {
  const said = \`Total: \${n} (\${m} shares)\`
  return db.query(\`SELECT ledger_sale.\${fn}($1)\`, [id, said])
}
`,
  })
  assert.doesNotMatch(through, /calls ledger|builds at run time/)
})
