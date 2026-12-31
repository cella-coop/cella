// The feat check's foreign writes: a feat's or a graft's SQL and
// TypeScript write and trigger only on its own schema's tables (and
// register in cella.*); any other write its migrations leave standing is
// refused, with no list of exceptions to name it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkSql } from '../sql-check.mjs'
import { refuse, scanTs } from '../writes.mjs'

// A throwaway tree with three feats, or those given, and the SQL files
// given for each owner, a graft by its hyphenated name; each file is
// `NNN.sql`. Answers the check's errors and what it found.
async function check(sql, feats = ['motion', 'invoice', 'member']) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-writes-'))
  try {
    for (const feat of feats) {
      mkdirSync(join(repo, 'apps/org/feats', feat, 'server/drivers/pg'), { recursive: true })
      writeFileSync(join(repo, 'apps/org/feats', feat, 'feat.toml'), `name = "${feat}"\n`)
    }
    writeFileSync(join(repo, 'apps/org/app.toml'), 'name = "org"\n')
    for (const [owner, files] of Object.entries(sql)) {
      const dir = owner.includes('-') ? join('apps/org/grafts', owner, 'server/drivers/pg') : join('apps/org/feats', owner, 'server/drivers/pg')
      mkdirSync(join(repo, dir), { recursive: true })
      files.forEach((text, i) => writeFileSync(join(repo, dir, `00${i + 1}.sql`), text))
    }
    const found = { powers: [], guards: [], cites: [], personal: [], impersonal: [], columns: [], foreign: [] }
    const grafts = Object.keys(sql).filter((owner) => owner.includes('-')).map((owner) => owner.replaceAll('-', '_'))
    const known = new Set(['cella', ...feats, 'invoice_member', 'member_motion', ...grafts])
    const errors = await checkSql(repo, ['apps/org'], known, found)
    return { errors, found }
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

// The foreign writes a tree's SQL leaves standing, its check otherwise clean.
async function foreign(sql) {
  const { errors, found } = await check(sql)
  assert.deepEqual(errors, [])
  return found.foreign.map((f) => `${f.owner}: ${f.what}`)
}

const table = 'CREATE TABLE invoice_member.link (invoice uuid, member text);'

test('a graft writes and triggers on its own tables and registers in cella.*', async () => {
  assert.deepEqual(await foreign({
    'invoice-member': [`${table}
CREATE FUNCTION invoice_member.links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO invoice_member.link (invoice, member) VALUES (NEW.invoice, NEW.member);
  RETURN NEW;
END $$;
CREATE TRIGGER links AFTER INSERT ON invoice_member.link FOR EACH ROW EXECUTE FUNCTION invoice_member.links();
INSERT INTO cella.guard (op, fn, owner) VALUES ('invoice:invoice:issue', 'invoice_member.linked(jsonb)', 'invoice-member');`],
  }), [])
})

test('a graft that writes a feat\'s table, in a function, a CTE or the migration itself, is found', async () => {
  assert.deepEqual(await foreign({
    'invoice-member': [`${table}
CREATE FUNCTION invoice_member.pays() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE invoice.invoice SET paid = true WHERE id = NEW.invoice;
  RETURN NEW;
END $$;
CREATE FUNCTION invoice_member.voids(id uuid) RETURNS void LANGUAGE sql AS $$
  WITH gone AS (DELETE FROM member.member WHERE address = 'x' RETURNING address) SELECT 1
$$;
INSERT INTO member.kind (kind, owner) VALUES ('link', 'invoice-member');`],
  }), [
    'invoice-member: invoice_member.pays() writes invoice.invoice',
    'invoice-member: invoice_member.voids() writes member.member',
    'invoice-member: 001.sql writes member.kind',
  ])
})

test('a trigger on a feat\'s table or a lower-order graft\'s is found', async () => {
  assert.deepEqual(await foreign({
    'invoice-member': [`${table}
CREATE TRIGGER whose BEFORE INSERT ON invoice.invoice FOR EACH ROW EXECUTE FUNCTION invoice_member.whose();`],
    'invoice-member-motion': ['CREATE TRIGGER links AFTER INSERT ON invoice_member.link FOR EACH ROW EXECUTE FUNCTION invoice_member_motion.f();'],
    member: ['TRUNCATE member.member;'],
  }), [
    'invoice-member: trigger whose on invoice.invoice',
    'invoice-member-motion: trigger links on invoice_member.link',
  ])
})

test('a later migration that drops the trigger, or drops or replaces the function, takes the write away', async () => {
  const pays = `CREATE FUNCTION invoice_member.pays() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE invoice.invoice SET paid = true WHERE id = NEW.invoice;
  RETURN NEW;
END $$;
CREATE TRIGGER pays AFTER INSERT ON invoice.payment FOR EACH ROW EXECUTE FUNCTION invoice_member.pays();`
  assert.deepEqual(await foreign({ 'invoice-member': [pays, 'DROP TRIGGER pays ON invoice.payment;\nDROP FUNCTION invoice_member.pays();'] }), [])
  assert.deepEqual(await foreign({
    'invoice-member': [pays, `DROP TRIGGER pays ON invoice.payment;
CREATE OR REPLACE FUNCTION invoice_member.pays() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RETURN NEW;
END $$;`],
  }), [])
  assert.deepEqual(await foreign({ 'invoice-member': [pays, 'DROP FUNCTION invoice_member.pays() CASCADE;'] }), ['invoice-member: trigger pays on invoice.payment'])
})

test('a slice\'s TypeScript that writes another\'s table is found, its own and its tests not', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-writes-ts-'))
  try {
    const dir = 'apps/org/grafts/payslip-timesheet'
    mkdirSync(join(repo, dir, 'src/handlers'), { recursive: true })
    mkdirSync(join(repo, dir, 'src/_tests'), { recursive: true })
    writeFileSync(join(repo, dir, 'src/handlers/generate.ts'), [
      'await tx.query(`WITH t AS (UPDATE payslip.payslip SET minutes = 1 RETURNING minutes) SELECT 1`)',
      'await tx.query(`INSERT INTO payslip_timesheet.timed (payslip) VALUES ($1)`)',
      'await tx.query(`DELETE FROM timesheet.entry WHERE id = $1`)',
      '// update payslip.payslip in prose is no write',
    ].join('\n'))
    writeFileSync(join(repo, dir, 'src/_tests/seed.ts'), 'await tx.query(`INSERT INTO payslip.payslip VALUES (1)`)')
    assert.deepEqual((await scanTs(repo, dir, 'payslip-timesheet', 'payslip_timesheet')).map((f) => f.what), [
      'src/handlers/generate.ts writes payslip.payslip',
      'src/handlers/generate.ts writes timesheet.entry',
    ])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

const verbs = {
  insert: (table) => `INSERT INTO ${table} (id) VALUES ($1)`,
  update: (table) => `UPDATE ${table} SET id = $1`,
  delete: (table) => `DELETE FROM ${table} WHERE id = $1`,
  merge: (table) => `MERGE INTO ${table} AS t USING (SELECT $1 AS id) AS s ON t.id = s.id WHEN MATCHED THEN DELETE`,
  truncate: (table) => `TRUNCATE TABLE ${table}`,
  trigger: (table) => `CREATE TRIGGER changed AFTER INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION own.changed()`,
}

// All six kinds of target must resolve through Postgres's rules for
// unquoted lowercase, quoted names and mixed-case SQL keywords/names.
for (const [verb, statement] of Object.entries(verbs)) {
  for (const [spelling, table, format] of [
    ['lowercase', 'transaction.line', (s) => s.toLowerCase()],
    ['quoted', '"transaction"."line"', (s) => s],
    ['mixed', 'TrAnSaCtIoN.LiNe', (s) => s.replace(/\b(insert|into|update|delete|from|merge|using|truncate|table|create|trigger|after|on|for|each|row|execute|function)\b/gi, (w) => w[0].toLowerCase() + w.slice(1).toUpperCase())],
  ]) {
    test(`${verb} with ${spelling} names a foreign table and the notary's`, async () => {
      const repo = mkdtempSync(join(tmpdir(), 'cella-writes-ts-'))
      try {
        const dir = 'apps/org/grafts/own-other'
        const src = join(repo, dir, 'src')
        mkdirSync(src, { recursive: true })
        const own = spelling === 'quoted' ? '"own_other"."line"' : 'own_other.line'
        const notary = spelling === 'quoted' ? '"cella"."guard"' : 'cella.guard'
        writeFileSync(join(src, 'handler.ts'), [table, own, notary].map((target) =>
          `await tx.query(\`${format(statement(target))}\`)`,
        ).join('\n'))
        assert.deepEqual((await scanTs(repo, dir, 'own-other', 'own_other')).map((f) => f.what), [
          `src/handler.ts ${verb === 'trigger' ? 'triggers on' : 'writes'} transaction.line`,
          `src/handler.ts ${verb === 'trigger' ? 'triggers on' : 'writes'} cella.guard`,
        ])
      } finally {
        rmSync(repo, { recursive: true, force: true })
      }
    })
  }
}

test('literals, interpolation, CTEs, comments and own tables, the notary\'s found', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-writes-ts-'))
  try {
    const dir = 'apps/org/grafts/own-other'
    const src = join(repo, dir, 'src')
    mkdirSync(src, { recursive: true })
    writeFileSync(join(src, 'handler.ts'), [
      'const sql = `WITH changed AS (DELETE FROM "transaction"."line" WHERE id = ${id} RETURNING id) SELECT * FROM changed`',
      'const other = "UPDATE transaction.line SET id = 1"',
      'const ok = `INSERT INTO "own_other"."line" VALUES (1); DELETE FROM cella.guard WHERE id = 1`',
      '// `UPDATE transaction.line SET id = 1`',
      'const prose = "Please UPDATE transaction.line for the report"',
      'const dynamic = `UPDATE ${schema}.line SET id = 1`',
      'const commented = `-- UPDATE transaction.line SET id = 1\nSELECT 1`',
    ].join('\n'))
    assert.deepEqual((await scanTs(repo, dir, 'own-other', 'own_other')).map((f) => f.what), [
      'src/handler.ts writes transaction.line',
      'src/handler.ts writes transaction.line',
      'src/handler.ts writes cella.guard',
    ])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('unparseable interpolated writes, joined literals, and COPY FROM are checked, not prose or COPY TO', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-writes-ts-'))
  try {
    const dir = 'apps/org/grafts/own-other'
    const src = join(repo, dir, 'src')
    mkdirSync(src, { recursive: true })
    const sql = (table) => [
      `\`UPDATE ${table} SET \${set} WHERE id = $1\``,
      `\`INSERT INTO ${table} (\${columns}) VALUES (\${values})\``,
      `"DELETE FROM " + "${table} WHERE id = $1"`,
      `"UPDATE ${table}" + suffix`,
      `\`COPY ${table} (id) FROM STDIN\``,
    ]
    writeFileSync(join(src, 'handler.ts'), [
      ...sql('transaction.line'),
      ...sql('own_other.line'),
      ...sql('cella.guard'),
      '`CoPy "transaction"."line" FROM STDIN`',
      '`cOpY TrAnSaCtIoN.LiNe FROM STDIN`',
      '`COPY transaction.line TO STDOUT`',
      '`TRUNCATE TABLE own_other.line, transaction.line, cella.guard, transaction.extra ${tail}`',
      '`MERGE INTO transaction.line USING ${source} ON true WHEN MATCHED THEN DELETE`',
      '`CREATE TRIGGER changed AFTER INSERT ON transaction.line FOR EACH ROW ${body}`',
      '`WITH changed AS (UPDATE transaction.line SET ${set}) SELECT 1`',
      '"Please UPDATE transaction.line for the report"',
      '`-- UPDATE transaction.line SET ${set}\nSELECT 1`',
    ].map((s, i) => `const q${i} = ${s}`).join('\n'))
    assert.deepEqual((await scanTs(repo, dir, 'own-other', 'own_other')).map((f) => f.what), [
      ...Array(5).fill('src/handler.ts writes transaction.line'),
      ...Array(5).fill('src/handler.ts writes cella.guard'),
      'src/handler.ts writes transaction.line',
      'src/handler.ts writes transaction.line',
      'src/handler.ts writes transaction.line',
      'src/handler.ts writes cella.guard',
      'src/handler.ts writes transaction.extra',
      'src/handler.ts writes transaction.line',
      'src/handler.ts triggers on transaction.line',
      'src/handler.ts writes transaction.line',
    ])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a graft\'s trigger on a feat\'s table and its insert into one are refused, with no list to name them', async () => {
  const { errors, found } = await check({
    'invoice-member': [`${table}
CREATE TRIGGER whose BEFORE INSERT ON invoice.invoice FOR EACH ROW EXECUTE FUNCTION invoice_member.whose();
INSERT INTO invoice.line (invoice, cents) VALUES (NULL, 100);`],
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(refuse(found.foreign), [
    'apps/org/grafts/invoice-member/server/drivers/pg/001.sql: invoice-member trigger whose on invoice.invoice, a table it does not own: a slice writes only its own schema, and changes a feat only by calling that feat\'s published write',
    'apps/org/grafts/invoice-member/server/drivers/pg/001.sql: invoice-member 001.sql writes invoice.line, a table it does not own: a slice writes only its own schema, and changes a feat only by calling that feat\'s published write',
  ])
  assert.deepEqual(refuse([]), [])
})

// Only transaction writes journal lines: writes stay home refuses another
// slice's write of its tables with no rule of its own, and a graft that
// posts calls transaction's published write instead.
const journal = `CREATE TABLE transaction.entry (id uuid PRIMARY KEY);
CREATE TABLE transaction.line (entry uuid, account text, cents bigint);
CREATE TABLE transaction.journal (n bigint);
CREATE TABLE transaction.line_check (fn regprocedure, owner text);
CREATE FUNCTION transaction.register_line_check(fn regprocedure, owner text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO transaction.line_check (fn, owner) VALUES (register_line_check.fn, register_line_check.owner);
$$;
INSERT INTO transaction.journal (n) VALUES (0);`

test('only transaction writes journal lines: a graft\'s SQL writing or triggering on its tables is refused, a registered line check not', async () => {
  const { errors, found } = await check({
    transaction: [journal],
    'account-transaction': [`SELECT transaction.register_line_check('account_transaction.posts(transaction.line)', 'account-transaction');`],
    'invoice-transaction': [`CREATE TABLE invoice_transaction.posting (entry uuid, invoice uuid);
INSERT INTO transaction.line (entry, account, cents) VALUES (NULL, '411', 100);
CREATE FUNCTION invoice_transaction.corrects(id uuid) RETURNS void LANGUAGE sql AS $$
  UPDATE transaction.entry SET id = corrects.id WHERE id = corrects.id;
$$;
CREATE TRIGGER counts AFTER INSERT ON transaction.journal FOR EACH ROW EXECUTE FUNCTION invoice_transaction.counts();`],
  }, ['transaction', 'account', 'invoice'])
  assert.deepEqual(errors, [])
  const owns = 'a table it does not own: a slice writes only its own schema, and changes a feat only by calling that feat\'s published write'
  assert.deepEqual(refuse(found.foreign), [
    `apps/org/grafts/invoice-transaction/server/drivers/pg/001.sql: invoice-transaction 001.sql writes transaction.line, ${owns}`,
    `apps/org/grafts/invoice-transaction/server/drivers/pg/001.sql: invoice-transaction invoice_transaction.corrects() writes transaction.entry, ${owns}`,
    `apps/org/grafts/invoice-transaction/server/drivers/pg/001.sql: invoice-transaction trigger counts on transaction.journal, ${owns}`,
  ])
})

test('only transaction writes journal lines: a graft\'s TypeScript inserting a line is refused, its call of record not', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-writes-ts-'))
  try {
    const dir = 'apps/org/grafts/bill-transaction'
    mkdirSync(join(repo, dir, 'src/handlers'), { recursive: true })
    writeFileSync(join(repo, dir, 'src/handlers/post.ts'), [
      "import { record } from '@cella/org-transaction/api'",
      'const { entry } = await record(tx, posting)',
      'await tx.query(`INSERT INTO bill_transaction.posting (entry, bill) VALUES ($1, $2)`, [entry, bill])',
      'await tx.query(`INSERT INTO transaction.line (entry, account, cents) VALUES ($1, $2, $3)`, [entry, account, cents])',
    ].join('\n'))
    assert.deepEqual(refuse(await scanTs(repo, dir, 'bill-transaction', 'bill_transaction')), [
      'apps/org/grafts/bill-transaction/src/handlers/post.ts: bill-transaction src/handlers/post.ts writes transaction.line, a table it does not own: a slice writes only its own schema, and changes a feat only by calling that feat\'s published write',
    ])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a graft registers with the motion feat through its register functions, and an insert into the register is a foreign write', async () => {
  const { errors, found } = await check({
    'member-motion': [`SELECT motion.register_carries('admit', 'Admit a member', '[{"name": "member", "label": "Address", "type": "text"}]', 'member:member:admit', 'member-motion');
SELECT motion.register_cite('member:member:admit', 'admit-member', 'member-motion');
SELECT motion.register_cite_guard('member_motion.carried(jsonb)', 'member-motion');`],
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(found.foreign, [])
  assert.deepEqual(found.cites, [{ op: 'member:member:admit', power: 'admit-member', owner: 'member-motion' }])

  const inserted = await foreign({
    'member-motion': [`INSERT INTO motion.carries (kind, label, fields, owner) VALUES ('admit', 'Admit a member', '[]', 'member-motion');
INSERT INTO motion.cites (op, owner) VALUES ('member:member:admit', 'member-motion');`],
  })
  assert.deepEqual(inserted, ['member-motion: 001.sql writes motion.carries', 'member-motion: 001.sql writes motion.cites'])
  const refused = refuse(inserted.map((what) => ({ owner: 'member-motion', what: what.split(': ')[1], path: 'apps/org/grafts/member-motion/server/drivers/pg/001.sql' })))
  assert.equal(refused.length, 2)
  assert.match(refused[0], /member-motion 001.sql writes motion.carries, a table it does not own/)
})

test('a register call under another\'s name, or with an argument the check cannot read, is refused', async () => {
  const { errors } = await check({
    'member-motion': [`SELECT motion.register_cite('member:member:admit', 'admit-member', 'invoice-member');
SELECT motion.register_cite(lower('member:member:exit'), 'end-membership', 'member-motion');`],
  })
  assert.deepEqual(errors, [
    'apps/org/grafts/member-motion/server/drivers/pg/001.sql: registers by motion.register_cite as invoice-member, not as itself, member-motion',
    'apps/org/grafts/member-motion/server/drivers/pg/001.sql: calls motion.register_cite with an argument that is no literal string, which the check cannot see',
  ])
})

test("a slice registers the folds of the actions that write its schema, as itself, by a function of its own", async () => {
  const { errors, found } = await check({
    'invoice-member': [`${table}
CREATE FUNCTION invoice_member.fold_link(entry jsonb) RETURNS void LANGUAGE sql AS $$ SELECT $$;
SELECT cella.lets_fold('invoice:invoice:issue', 1, 'invoice_member.fold_link(jsonb)', 'invoice-member');`],
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(found.folds, [{ op: 'invoice:invoice:issue', version: 1, fn: 'invoice_member.fold_link(jsonb)', owner: 'invoice-member' }])
})

test("a fold registered as another, out of its own schema or not by literals is refused", async () => {
  const { errors } = await check({
    'invoice-member': [`${table}
SELECT cella.lets_fold('invoice:invoice:issue', 1, 'invoice_member.fold_link(jsonb)', 'member-motion');
SELECT cella.lets_fold('invoice:invoice:issue', 2, 'invoice.fold_issue(jsonb)', 'invoice-member');
SELECT cella.lets_fold('invoice:invoice:issue', 3, 'invoice_member.' || 'fold(jsonb)', 'invoice-member');`],
  })
  assert.deepEqual(errors.map((e) => e.replace(/^.*?: /, '')), [
    'registers by cella.lets_fold as member-motion, not as itself, invoice-member',
    "registers the fold invoice.fold_issue(jsonb) of invoice:invoice:issue: a fold is a function in its owner's own schema, invoice_member",
    'calls cella.lets_fold with an argument that is no literal, which the check cannot see',
  ])
})

test('a Ref kind or role declared as another, or not by literals, is refused', async () => {
  const { errors } = await check({
    'invoice-member': [`SELECT cella.lets_refer('invoices', 'invoice-member');
SELECT cella.lets_ref('invoices', 'about', 'is about it', 'invoice-member');
SELECT cella.lets_refer('members', 'member-motion');
SELECT cella.lets_ref('invoices', 'against', 'is against it', 'invoice');
SELECT cella.lets_ref('invoices', lower('from'), 'is from it', 'invoice-member');
SELECT cella.lets_ref('invoices', 'billed', 'bills it', 'invoice-member', 'invoice_member.carried_billed(jsonb)');
SELECT cella.lets_ref('invoices', 'paid', 'pays it', 'invoice-member', 'invoice.carried_paid(jsonb)');`],
  })
  assert.deepEqual(errors.map((e) => e.replace(/^.*?: /, '')), [
    'registers by cella.lets_refer as member-motion, not as itself, invoice-member',
    'registers by cella.lets_ref as invoice, not as itself, invoice-member',
    'calls cella.lets_ref with an argument that is no literal string, which the check cannot see',
    "reads the carried Refs of invoices in the role paid by invoice.carried_paid(jsonb): a reading is a function in its owner's own schema, invoice_member",
  ])
})

// Org's core with core's circles, the register, the notary's SQL and one
// core library, `ledger`, each library's SQL as given. Answers the
// check's errors and the foreign writes it found.
async function core({ ledger = '', notary = '' }) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-writes-core-'))
  try {
    const write = (dir, text) => {
      mkdirSync(join(repo, dir), { recursive: true })
      writeFileSync(join(repo, dir, '001.sql'), text)
    }
    mkdirSync(join(repo, 'apps/org'), { recursive: true })
    writeFileSync(join(repo, 'apps/org/app.toml'), 'name = "org"\n')
    write('apps/org/core/feats/circle/server/drivers/pg', 'CREATE SCHEMA circle;\nCREATE TABLE circle.circle (id text PRIMARY KEY);')
    write('apps/org/core/feats/policy/server/drivers/pg', 'CREATE SCHEMA policy;\nCREATE TABLE policy.policy (id text PRIMARY KEY);')
    write('apps/org/core/ledger/sql', `CREATE SCHEMA ledger;\nCREATE TABLE ledger.line (id text PRIMARY KEY);\n${ledger}`)
    if (notary) {
      write('apps/org/core/notary/sql', notary)
    }
    const found = { powers: [], guards: [], cites: [], personal: [], impersonal: [], columns: [], foreign: [] }
    const errors = await checkSql(repo, ['apps/org'], new Set(['cella', 'circle', 'policy', 'ledger']), found)
    return { errors: errors.join('\n'), foreign: found.foreign.map((f) => `${f.owner}: ${f.what}`) }
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

test('a core library\'s SQL that writes or triggers on another core library\'s table is found, its own not', async () => {
  const { foreign } = await core({ ledger: `INSERT INTO ledger.line (id) VALUES ('a');
INSERT INTO policy.policy (id) VALUES ('a');
CREATE FUNCTION ledger.opens() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE circle.circle SET id = NEW.id WHERE id = NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER opens AFTER INSERT ON policy.policy FOR EACH ROW EXECUTE FUNCTION ledger.opens();` })
  assert.deepEqual(foreign, [
    'ledger: 001.sql writes policy.policy',
    'ledger: ledger.opens() writes circle.circle',
    'ledger: trigger opens on policy.policy',
  ])
  assert.match(refuse([{ owner: 'ledger', what: '001.sql writes policy.policy', path: 'apps/org/core/ledger/sql/001.sql' }])[0], /a table it does not own/)
})

test('a core library\'s SQL writes cella.* only to register; the notary\'s writes the log', async () => {
  const log = await core({ ledger: `INSERT INTO cella.entry (n) VALUES (1);
UPDATE cella.head SET n = 2;` })
  assert.match(log.errors, /writes cella\.entry: a core library writes cella\.\* only to register its guards, its powers, its personal columns or who reads; only the notary writes the log/)
  assert.match(log.errors, /writes cella\.head: a core library writes cella\.\* only to register/)
  const registers = await core({ ledger: `INSERT INTO cella.power (op, power, amount, owner) VALUES ('ledger:line:post', 'post-line', NULL, 'ledger');` })
  assert.equal(registers.errors, '')
  const notary = await core({ notary: `CREATE TABLE cella.entry (n bigint);
INSERT INTO cella.entry (n) VALUES (0);` })
  assert.deepEqual([notary.errors, notary.foreign], ['', []])
})

// A package's src/ with one file of the lines given, scanned as the
// owner named; answers what was found, each as `refuse` says it.
async function scanned(dir, owner, own, lines, options) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-writes-ts-'))
  try {
    mkdirSync(join(repo, dir, 'src'), { recursive: true })
    writeFileSync(join(repo, dir, 'src/handler.ts'), lines.join('\n'))
    const found = await scanTs(repo, dir, owner, own, options)
    return { what: found.map((f) => f.what), refused: refuse(found) }
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

test('a core library\'s TypeScript that writes another core library\'s table is found, its own not', async () => {
  const { what } = await scanned('apps/org/core/ledger/ts', 'ledger', 'ledger', [
    'await db.query(`INSERT INTO ledger.line (id) VALUES ($1)`)',
    'await db.query(`UPDATE policy.policy SET id = $1`)',
    'await db.query(`DELETE FROM circle.circle WHERE id = ${id}`)',
  ])
  assert.deepEqual(what, ['src/handler.ts writes policy.policy', 'src/handler.ts writes circle.circle'])
})

test('a core library\'s or a slice\'s TypeScript that writes the log is refused, the notary\'s not', async () => {
  const lines = ['await db.query(`INSERT INTO cella.entry (n) VALUES ($1)`)', 'await db.query(`UPDATE cella.head SET n = n + 1`)']
  const ledger = await scanned('apps/org/core/ledger/ts', 'ledger', 'ledger', lines)
  assert.deepEqual(ledger.what, ['src/handler.ts writes cella.entry', 'src/handler.ts writes cella.head'])
  assert.match(ledger.refused[0], /ledger src\/handler\.ts writes cella\.entry, the notary's: only the notary writes cella\.\*/)
  const feat = await scanned('apps/org/feats/invoice', 'invoice', 'invoice', lines)
  assert.equal(feat.what.length, 2)
  const notary = await scanned('apps/org/core/notary/ts', 'notary', 'notary', lines, { notary: true })
  assert.deepEqual(notary.what, [])
})

test('a handler that calls cella.begin, cella.rehearse, cella.submit or cella.follow itself is refused; write in @cella/org-db calls them', async () => {
  const lines = [
    'await tx.query(`SELECT cella.begin($1, $2, $3)`, [op, actor, signed])',
    'await tx.query(`SELECT cella.rehearse($1, $2, decode($3, \'hex\'))`, [op, actor, device])',
    'await tx.query(\'SELECT verdict FROM cella.submit($1, $2, $3, $4)\', [op, payload, actor, signed])',
    'await tx.query(`SELECT verdict FROM CELLA.FOLLOW(${args})`)',
    'await tx.query(\'SELECT cella.begin_import($1, $2, $3)\', [key, source, slices])',
    'await tx.query(\'SELECT verdict FROM cella.submit_import($1)\', [batch])',
    'await tx.query(\'SELECT cella.begin_as_scope($1, $2)\', [op, request])',
    '// cella.submit in prose is no call',
    'const reason = "the write was not begun by cella.begin"',
  ]
  const handler = await scanned('apps/org/feats/invoice', 'invoice', 'invoice', lines)
  assert.deepEqual(handler.what, [
    'src/handler.ts calls cella.begin',
    'src/handler.ts calls cella.rehearse',
    'src/handler.ts calls cella.submit',
    'src/handler.ts calls cella.follow',
    'src/handler.ts calls cella.begin_import',
    'src/handler.ts calls cella.submit_import',
    'src/handler.ts calls cella.begin_as_scope',
  ])
  assert.match(handler.refused[2], /invoice src\/handler\.ts calls cella\.submit, which only write in @cella\/org-db calls: a handler writes through write/)
  const db = await scanned('apps/org/core/libs/db/ts', 'db', 'db', lines, { writer: true })
  assert.deepEqual(db.what, [])
})

test('the shell\'s TypeScript that writes a table or calls the notary is refused: it owns no schema', async () => {
  const lines = [
    'await db.query(\'SELECT verdict FROM cella.submit($1, $2, $3, $4)\', [op, payload, actor, signed])',
    'await db.query(`INSERT INTO cella.entry (n) VALUES ($1)`)',
    'await db.query(`UPDATE invoice.invoice SET due = $1`)',
    'const reason = "a handler writes through write, which calls cella.submit"',
  ]
  const shell = await scanned('apps/org/core/shells/web', '@cella/org', null, lines)
  assert.deepEqual(shell.what, ['src/handler.ts calls cella.submit', 'src/handler.ts writes cella.entry', 'src/handler.ts writes invoice.invoice'])
  assert.match(shell.refused[1], /@cella\/org src\/handler\.ts writes cella\.entry, the notary's: only the notary writes cella\.\*/)
  assert.match(shell.refused[2], /@cella\/org src\/handler\.ts writes invoice\.invoice: the shell owns no schema and writes no SQL/)
  assert.match(shell.refused[0], /@cella\/org src\/handler\.ts calls cella\.submit, which only write in @cella\/org-db calls/)
})
