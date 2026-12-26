// The feat check's power rules: what an action's label in commands.ts says it needs
// is what its feat registers in cella.power, or for an action a motion
// carries what motion.cites lists it with, and only the op's own feat
// registers it, and a mandate a fixture adopts or a legal mandate a pack
// enacts grants it, with no right beside them; every op a mandate scoped
// to its holder covers registers whose record it concerns, but those
// tools/whose.mjs lists; and every action folds, by its own slice's fold
// or a graft's.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { agree, covered, enacted, granted, mandates, unfolded, unfollowed, unregistered } from '../powers.mjs'
import { enacted as rows } from '../legal.mjs'
import { amounted, checkSql, placed, undeclared, uncarried, unowned, unpriced } from '../sql-check.mjs'

const file = 'apps/org/feats/invoice/src/models/commands.ts'
const op = (o, power = null, amount = null, check = null) => ({ op: o, power, amount, check, file })
const row = (o, power, amount = null, owner = 'invoice') => ({ op: o, power, amount, owner })

test('commands.ts and cella.power agree', () => {
  assert.deepEqual(agree([op('invoice:invoice:issue', 'issue-invoice'), op('invoice:invoice:send')], [row('invoice:invoice:issue', 'issue-invoice')]), [])
})

test('a power in commands.ts that no SQL registers is refused', () => {
  const [e] = agree([op('invoice:invoice:issue', 'issue-invoice')], [])
  assert.match(e, /invoice:invoice:issue needs issue-invoice, which no SQL registers in cella.power/)
})

test('a power or amount that differs is refused', () => {
  assert.match(agree([op('invoice:invoice:issue', 'issue-invoice')], [row('invoice:invoice:issue', 'pay-supplier')])[0], /but cella.power registers pay-supplier/)
  assert.match(
    agree([op('transaction:transaction:pay', 'pay-supplier', 'amount')], [row('transaction:transaction:pay', 'pay-supplier', null, 'transaction')])[0],
    /needs pay-supplier up to its amount, but cella.power registers pay-supplier$/,
  )
})

test('a registered power that commands.ts does not name, or registered twice, is refused', () => {
  assert.match(agree([op('invoice:invoice:send')], [row('invoice:invoice:send', 'issue-invoice')])[0], /which its label does not name/)
  assert.match(agree([], [row('invoice:invoice:lost', 'issue-invoice')])[0], /which no commands.ts declares/)
  const twice = agree([op('invoice:invoice:issue', 'issue-invoice')], [row('invoice:invoice:issue', 'issue-invoice'), row('invoice:invoice:issue', 'issue-invoice')])
  assert.match(twice[0], /registers a power on invoice:invoice:issue twice/)
})

// A throwaway tree with one app and four feats, each with one SQL file,
// and SQL for any graft named in `sql` by its hyphenated name.
async function check(sql) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-sql-'))
  try {
    for (const feat of ['circle', 'motion', 'invoice', 'member']) {
      mkdirSync(join(repo, 'apps/org/feats', feat, 'server/drivers/pg'), { recursive: true })
      writeFileSync(join(repo, 'apps/org/feats', feat, 'feat.toml'), `name = "${feat}"\n`)
    }
    writeFileSync(join(repo, 'apps/org/app.toml'), 'name = "org"\n')
    for (const [owner, text] of Object.entries(sql)) {
      const dir = owner.startsWith('core/feats/') || owner.startsWith('core/grafts/') ? join('apps/org', owner, 'server/drivers/pg') : owner.startsWith('core/') ? join('apps/org', owner, 'sql') : owner.includes('-') ? join('apps/org/grafts', owner, 'server/drivers/pg') : join('apps/org/feats', owner, 'server/drivers/pg')
      mkdirSync(join(repo, dir), { recursive: true })
      writeFileSync(join(repo, dir, '001.sql'), text)
    }
    const found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [] }
    const known = new Set(['cella', 'circle', 'invoice', 'member', 'motion', 'circle_person', 'circle_member', 'circle_invoice_member', 'member_motion', 'invoice_member'])
    const errors = await checkSql(repo, ['apps/org'], known, found)
    return { errors, powers: found.powers, found }
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

test('a feat registers powers only on its own ops, as literal rows, under its own name', async () => {
  const own = await check({ invoice: `INSERT INTO cella.power (op, power, amount, owner) VALUES ('invoice:invoice:issue', 'issue-invoice', NULL, 'invoice');` })
  assert.deepEqual([own.errors, own.powers], [[], [row('invoice:invoice:issue', 'issue-invoice')]])

  const other = await check({ member: `INSERT INTO cella.power (op, power, amount, owner) VALUES ('invoice:invoice:issue', 'issue-invoice', NULL, 'member');` })
  assert.match(other.errors.join('\n'), /registers a power on invoice:invoice:issue, an op of invoice: only invoice names what its ops need/)

  const named = await check({ invoice: `INSERT INTO cella.power (op, power, amount, owner) VALUES ('invoice:invoice:issue', 'issue-invoice', NULL, 'member');` })
  assert.match(named.errors.join('\n'), /registers a power as member, not as itself, invoice/)

  const queried = await check({ invoice: `INSERT INTO cella.power (op, power, amount, owner) SELECT 'invoice:invoice:issue', 'issue-invoice', NULL, 'invoice';` })
  assert.match(queried.errors.join('\n'), /a power is a literal row/)
})

test('only a feat registers the keyring, and nothing else in cella is written', async () => {
  const keyring = await check({ member: `INSERT INTO cella.keyring (fn, owner) VALUES ('member.verifies(text, bytea)', 'member');` })
  assert.deepEqual(keyring.errors, [])
  const log = await check({ member: `INSERT INTO cella.receipt (n) VALUES (1);` })
  assert.match(log.errors.join('\n'), /writes cella.receipt: a feat writes cella.\* only to register its guards, its powers, its personal columns, the keyring or who reads/)
})

test('only core\'s circles register the importer', async () => {
  const importer = `INSERT INTO cella.importer (fn, owner) VALUES ('circle.batch_for(bytea)', 'circle');`
  const circles = await check({ 'core/circle': importer })
  assert.deepEqual(circles.errors, [])
  const feat = await check({ member: importer })
  assert.match(feat.errors.join('\n'), /registers the importer: only core's circles, which hold mandates, say which batch mandate names an import key, not feat member/)
  const lib = await check({ 'core/person': importer })
  assert.match(lib.errors.join('\n'), /registers the importer: only core's circles/)
})

test('who reads a feat is registered by literal rows: its powers by the feat or a graft joining it, the authority by a feat or a graft, reaches by a graft', async () => {
  const reading = (what, owner) => `INSERT INTO cella.reading (what, key, power, owner) VALUES ('${what}', NULL, 'issue-invoice', '${owner}');`
  const own = await check({ invoice: reading('invoice', 'invoice'), 'invoice-member': reading('member', 'invoice-member') })
  assert.deepEqual(own.errors, [])
  const other = await check({ invoice: reading('member', 'invoice') })
  assert.match(other.errors.join('\n'), /registers who reads member: a feat says who reads only invoice/)
  const beside = await check({ 'circle-member': reading('invoice', 'circle-member') })
  assert.match(beside.errors.join('\n'), /registers who reads invoice: a graft says who reads only circle, member/)
  const queried = await check({ invoice: `INSERT INTO cella.reading (what, key, power, owner) SELECT 'invoice', NULL, 'issue-invoice', 'invoice';` })
  assert.match(queried.errors.join('\n'), /registers cella.reading from a query: each is a literal row/)

  const authority = `INSERT INTO cella.authority (fn, owner) VALUES ('circle_member.may(text, text, bigint, date)', 'circle-member');`
  assert.deepEqual((await check({ 'circle-member': authority })).errors, [])
  // The feat that says whose seat counts, as membership does, holds it.
  const byFeat = await check({ member: `INSERT INTO cella.authority (fn, owner) VALUES ('member.may(text, text, bigint, date)', 'member');` })
  assert.deepEqual(byFeat.errors, [])
  const queriedAuthority = await check({ member: `INSERT INTO cella.authority (fn, owner) SELECT 'member.may(text, text, bigint, date)', 'member';` })
  assert.match(queriedAuthority.errors.join('\n'), /registers cella.authority from a query: each is a literal row/)

  const reach = (what, owner) => `INSERT INTO cella.reach (what, fn, owner) VALUES ('${what}', 'invoice_member.reaches(text, text)', '${owner}');`
  assert.deepEqual((await check({ 'invoice-member': reach('invoice', 'invoice-member') })).errors, [])
  const notJoined = await check({ 'invoice-member': reach('circle', 'invoice-member') })
  assert.match(notJoined.errors.join('\n'), /registers who reads circle: a graft says who reads only invoice, member/)
  const reachByFeat = await check({ invoice: reach('invoice', 'invoice') })
  assert.match(reachByFeat.errors.join('\n'), /registers cella.reach: only a graft opens/)
})

test('a slice keeps row-level policies and alters functions only in its own schema', async () => {
  const own = await check({
    invoice: `CREATE POLICY reads ON invoice.invoice FOR SELECT TO cella_app USING ((SELECT cella.sees('invoice')));
      ALTER FUNCTION invoice.total(text) SECURITY DEFINER SET search_path = pg_catalog, pg_temp;`,
  })
  assert.deepEqual(own.errors, [])
  const other = await check({ 'invoice-member': `CREATE POLICY reads ON invoice.invoice FOR SELECT TO cella_app USING (true);` })
  assert.match(other.errors.join('\n'), /creates the policy reads on invoice.invoice: graft invoice-member creates and grants only in its own schema, invoice_member/)
  const altered = await check({ 'invoice-member': `ALTER FUNCTION invoice.total(text) SECURITY DEFINER;` })
  assert.match(altered.errors.join('\n'), /alters invoice.total: graft invoice-member creates and grants only in its own schema/)
  const path = await check({ invoice: `ALTER FUNCTION invoice.total(text) SET search_path = invoice;` })
  assert.match(path.errors.join('\n'), /invoice.total sets search_path beyond the catalog/)
})

test('a slice renames, moves, gives away, alters, comments and grants only in its own schema, by every DDL form', async () => {
  const own = await check({
    invoice: `ALTER TABLE invoice.invoice RENAME TO bill;
      ALTER TABLE invoice.bill RENAME COLUMN total TO amount;
      ALTER FUNCTION invoice.total(text) RENAME TO sum;
      ALTER FUNCTION invoice.sum(text) OWNER TO cella_app;
      ALTER SEQUENCE invoice.number RESTART;
      CREATE DOMAIN invoice.cents AS bigint;
      ALTER DOMAIN invoice.cents SET NOT NULL;
      CREATE TYPE invoice.state AS ENUM ('draft');
      ALTER TYPE invoice.state ADD VALUE 'sent';
      ALTER TYPE invoice.state RENAME VALUE 'sent' TO 'issued';
      COMMENT ON FUNCTION invoice.sum(text) IS 'the total';
      DROP TYPE invoice.state;
      GRANT USAGE ON TYPE invoice.cents TO cella_app;`,
  })
  assert.deepEqual(own.errors, [])
  const forms = {
    'ALTER TABLE invoice.invoice RENAME TO bill': /renames invoice.invoice: graft invoice-member creates and grants only in its own schema/,
    'ALTER TABLE invoice.invoice RENAME COLUMN total TO amount': /renames invoice.invoice.total: graft/,
    'ALTER FUNCTION invoice.total(text) RENAME TO sum': /renames invoice.total: graft/,
    'ALTER SCHEMA invoice_member RENAME TO bills': /renames the schema invoice_member to bills: graft/,
    'ALTER TABLE invoice.invoice SET SCHEMA invoice_member': /moves invoice.invoice: graft/,
    'ALTER TABLE invoice_member.kept SET SCHEMA invoice': /moves invoice_member.kept to invoice: graft/,
    'ALTER FUNCTION invoice.total(text) SET SCHEMA invoice_member': /moves invoice.total: graft/,
    'ALTER TABLE invoice.invoice OWNER TO cella_app': /alters invoice.invoice: graft/,
    'ALTER FUNCTION invoice.total(text) OWNER TO cella_app': /changes the owner of invoice.total: graft/,
    'ALTER SCHEMA invoice OWNER TO cella_app': /changes the owner of invoice: graft/,
    "ALTER TYPE invoice.state ADD VALUE 'void'": /alters invoice.state: graft/,
    'ALTER TYPE invoice.pair ADD ATTRIBUTE note text': /alters invoice.pair: graft/,
    'ALTER TYPE invoice.state SET (RECEIVE = NONE)': /alters invoice.state: graft/,
    'ALTER SEQUENCE invoice.number RESTART': /alters invoice.number: graft/,
    'CREATE DOMAIN invoice.cents AS bigint': /creates invoice.cents: graft/,
    'ALTER DOMAIN invoice.cents SET NOT NULL': /alters invoice.cents: graft/,
    'DROP TYPE invoice.state': /drops invoice.state: graft/,
    "COMMENT ON FUNCTION invoice.total(text) IS 'audience: shared: why'": /comments on invoice.total: graft/,
    "COMMENT ON VIEW invoice.open IS 'guard query: its open invoices'": /comments on invoice.open: graft/,
    'GRANT USAGE ON TYPE invoice.cents TO cella_app': /grants on invoice: graft/,
  }
  for (const [form, refusal] of Object.entries(forms)) {
    assert.match((await check({ 'invoice-member': `CREATE SCHEMA invoice_member;\n${form};` })).errors.join('\n'), refusal, form)
  }
})

test('a statement the SQL check does not read is refused, in a slice and in a core library, and the notary\'s is not', async () => {
  for (const form of [
    'CREATE RULE keep AS ON INSERT TO invoice.invoice DO INSTEAD NOTHING',
    'CREATE MATERIALIZED VIEW invoice.totals AS SELECT 1 AS one',
    'ALTER DEFAULT PRIVILEGES IN SCHEMA invoice GRANT SELECT ON TABLES TO cella_app',
    'CREATE STATISTICS invoice.s ON a, b FROM invoice.invoice',
    'CREATE EVENT TRIGGER watch ON ddl_command_end EXECUTE FUNCTION invoice.watch()',
  ]) {
    const kind = form.split(' ').slice(0, 2).join(' ')
    assert.match((await check({ invoice: `${form};` })).errors.join('\n'), /statement, which the SQL check does not read/, kind)
  }
  assert.match((await check({ 'core/feats/audit': 'CREATE SCHEMA audit;\nCREATE RULE keep AS ON INSERT TO audit.log DO INSTEAD NOTHING;' })).errors.join('\n'), /holds a Rule statement, which the SQL check does not read/)
  assert.doesNotMatch((await check({ 'core/feats/audit': 'CREATE SCHEMA audit;\nCREATE EVENT TRIGGER watch ON ddl_command_end EXECUTE FUNCTION audit.watch();' })).errors.join('\n'), /does not read/)
  assert.doesNotMatch((await check({ 'core/notary': 'CREATE EXTENSION IF NOT EXISTS pgcrypto;' })).errors.join('\n'), /does not read/)
})

test('a graft registers guards on ops of the feats it joins and of the lower-order grafts it builds on, and no others', async () => {
  const guard = (op, owner) => `INSERT INTO cella.guard (op, fn, owner) VALUES ('${op}', 'cella.action()', '${owner}');`
  const lower = await check({
    'circle-member': 'SELECT 1;',
    'circle-invoice-member': guard('circle-member:seat:add', 'circle-invoice-member') + guard('member:member:admit', 'circle-invoice-member'),
  })
  assert.deepEqual(lower.errors, [])
  const beside = await check({ 'circle-member': guard('invoice-member:link:add', 'circle-member') })
  assert.match(beside.errors.join('\n'), /registers a guard on invoice-member:link:add, an op of invoice-member, which circle-member neither joins nor builds on/)
  const higher = await check({ 'circle-member': guard('circle-invoice-member:roll:fix', 'circle-member') })
  assert.match(higher.errors.join('\n'), /an op of circle-invoice-member, which circle-member neither joins nor builds on/)
})


test('a feat or a graft registers guards on the ops of core\'s grafts, as on core\'s circles\'', async () => {
  const guard = (op, owner) => `INSERT INTO cella.guard (op, fn, owner) VALUES ('${op}', 'cella.action()', '${owner}');`
  const graft = await check({
    'core/grafts/circle-person': 'CREATE SCHEMA circle_person;',
    'member-motion': guard('circle-person:support:grant', 'member-motion'),
  })
  assert.deepEqual(graft.errors, [])
  const unknown = await check({ 'member-motion': guard('circle-person:support:grant', 'member-motion') })
  assert.match(unknown.errors.join('\n'), /registers a guard on circle-person:support:grant, an op of circle-person, which member-motion neither joins nor builds on/)
})

test('core\'s circles are every slice\'s: a feat reads circle.* and guards core\'s ops, and the library registers its own ops\' powers', async () => {
  const lib = `CREATE SCHEMA circle;
CREATE TABLE circle.seat (circle text, member text);
INSERT INTO cella.power (op, power, amount, owner) VALUES ('circle:circle:message', 'discuss', NULL, 'circle');`
  const reads = `CREATE FUNCTION invoice.sits(payload jsonb) RETURNS text LANGUAGE sql STABLE RETURN (SELECT min(s.member) FROM circle.seat s);
INSERT INTO cella.guard (op, fn, owner) VALUES ('circle:circle:message', 'invoice.sits(jsonb)', 'invoice');`
  const both = await check({ 'core/feats/circle': lib, invoice: reads })
  assert.deepEqual(both.errors, [])
  assert.deepEqual(both.powers, [row('circle:circle:message', 'discuss', null, 'circle')])
  const policy = await check({ 'core/feats/circle': `CREATE SCHEMA circle;\nCREATE VIEW circle.v AS SELECT 1 AS one FROM policy.policy;` })
  assert.match(policy.errors.join('\n'), /policy is outside/, 'a core library reads the libraries its package depends on, and none here')
})

test('an op with neither a power nor a check is refused: nothing is allowed by omission', () => {
  const none = covered([op('invoice:invoice:send')], { guards: [], cites: [] })
  assert.match(none[0], /invoice:invoice:send names neither a power nor a check: no action is allowed by omission/)
  assert.deepEqual(covered([op('invoice:invoice:issue', 'issue-invoice')], { guards: [], cites: [] }), [])
  const odd = covered([op('invoice:invoice:send', null, null, 'anyone')], { guards: [], cites: [] })
  assert.match(odd[0], /declares the check anyone, which is none of first/)
})

test('a declared check is backed by SQL: a guard on the op', () => {
  const first = op('person:person:first', null, null, 'first')
  assert.match(covered([first], { guards: [], cites: [] })[0], /person:person:first checks first, but no SQL registers a guard on it in cella.guard/)
  assert.deepEqual(covered([first], { guards: [{ op: 'person:person:first', owner: 'person' }], cites: [] }), [])
})

test('a socket\'s command checks host, backed by the socket a core feat offers for it', () => {
  const attach = op('blob:attachment:attach', null, null, 'host')
  assert.match(covered([attach], { guards: [], cites: [] })[0], /blob:attachment:attach checks host, but no core feat offers a socket whose command it is/)
  assert.deepEqual(covered([attach], { guards: [], cites: [], sockets: [{ socket: 'attachments', op: 'blob:attachment:attach', owner: 'blob' }] }), [])
})

test('a stance is no check: check roll is refused, with a guard on the op or without one, and a stance names vote', () => {
  const roll = covered([op('motion:motion:vote', null, null, 'roll')], { guards: [{ op: 'motion:motion:vote', owner: 'membership-motion' }], cites: [] })
  assert.match(roll[0], /motion:motion:vote checks roll, which is no check: a stance needs the power its procedure gives the seats on the roll, so name it, vote, and list it in motion.stance_power/)
  const both = covered([op('motion:motion:vote', 'vote', null, 'roll')], { guards: [], cites: [] })
  assert.match(both[0], /motion:motion:vote checks roll, which is no check/)
  assert.deepEqual(covered([op('motion:motion:vote', 'vote')], { guards: [], cites: [] }), [])
})

test('a stance names the power motion.stance_power lists it with, which its procedure gives the seats on the roll, and is in no other register', () => {
  const vote = op('motion:motion:vote', 'vote')
  const given = (power, o = 'motion:motion:vote') => ({ op: o, power, owner: 'motion' })
  assert.deepEqual(agree([vote], [], [], [given('vote')]), [])
  assert.match(agree([vote], [], [], [given('ballot')])[0], /motion:motion:vote needs vote, but motion.stance_power lists it with ballot/)
  assert.match(agree([op('motion:motion:vote', 'vote', 'amount')], [], [], [given('vote')])[0], /caps no amount/)
  assert.match(agree([op('motion:motion:vote')], [], [], [given('vote')])[0], /motion:motion:vote needs no power, but motion.stance_power lists it with vote/)
  assert.match(agree([], [], [], [given('vote')])[0], /lists motion:motion:vote in motion.stance_power, which no commands.ts declares/)
  assert.match(agree([vote], [row('motion:motion:vote', 'vote', null, 'motion')], [], [given('vote')])[0], /listed in motion.stance_power and registered elsewhere: a stance's power is its procedure's alone/)
  assert.match(agree([vote], [], [])[0], /needs vote, which no SQL registers in cella.power, motion.cites or motion.stance_power/)
})

test('what is the actor\'s own is no check: an action of theirs names the power a mandate scoped to its holder grants, and check self is refused', () => {
  const self = covered([op('member:member:profile', null, null, 'self')], { guards: [{ op: 'member:member:profile', owner: 'member' }], cites: [] })
  assert.match(self[0], /member:member:profile checks self, which is no check: .* so name the power, as keep-profile or log-time/)
  const both = covered([op('member:member:profile', 'keep-profile', null, 'self')], { guards: [], cites: [] })
  assert.match(both[0], /member:member:profile checks self, which is no check/)
  assert.deepEqual(covered([op('member:member:profile', 'keep-profile')], { guards: [], cites: [] }), [])
})

test('a passed motion is no check: check decided is refused, with a power or without one, even listed in motion.cites', () => {
  const decided = op('member:member:admit', null, null, 'decided')
  const cites = [{ op: 'member:member:admit', power: 'admit-member', owner: 'member-motion' }]
  assert.match(covered([decided], { guards: [{ op: 'member:member:admit', owner: 'member' }], cites })[0], /member:member:admit checks decided, which is no check: .* name the power and list it in motion.cites, as admit-member/)
  const both = covered([op('member:member:admit', 'admit-member', null, 'decided')], { guards: [], cites })
  assert.match(both[0], /member:member:admit checks decided, which is no check/)
  assert.deepEqual(covered([op('member:member:admit', 'admit-member')], { guards: [], cites }), [])
})

test('an action a motion carries names the power motion.cites lists it with, a collective mandate\'s, and is in no cella.power', () => {
  const admit = op('member:member:admit', 'admit-member')
  const cite = (power, owner = 'member-motion') => ({ op: 'member:member:admit', power, owner })
  assert.deepEqual(agree([admit], [], [cite('admit-member')]), [])
  assert.match(agree([admit], [], [cite('suspend-member')])[0], /member:member:admit needs admit-member, but motion.cites lists it with suspend-member/)
  assert.match(agree([op('member:member:admit', 'admit-member', 'amount')], [], [cite('admit-member')])[0], /a collective mandate's, which caps no amount/)
  assert.match(agree([op('member:member:admit')], [], [cite('admit-member')])[0], /member:member:admit needs admit-member in motion.cites, which its label does not name/)
  assert.match(agree([], [], [cite('admit-member')])[0], /lists member:member:admit in motion.cites, which no commands.ts declares/)
  assert.match(agree([admit], [row('member:member:admit', 'admit-member')], [cite('admit-member')])[0], /registered in cella.power and listed in motion.cites: a power is a seat's or a motion's, never both/)
  assert.match(agree([admit], [], [])[0], /needs admit-member, which no SQL registers in cella.power, motion.cites or motion.stance_power/)
})

test('a column that may hold personal data is registered personal or commented not personal, in its own schema', async () => {
  const table = `CREATE TABLE member.member (address text PRIMARY KEY, name text NOT NULL, shares integer, email text);`
  const bare = await check({ member: table })
  assert.deepEqual(undeclared(bare.found), [
    'apps/org/feats/member/server/drivers/pg/001.sql: member.member.address may hold personal data: register it in cella.personal, or comment it \'not personal: why\'',
    'apps/org/feats/member/server/drivers/pg/001.sql: member.member.name may hold personal data: register it in cella.personal, or comment it \'not personal: why\'',
    'apps/org/feats/member/server/drivers/pg/001.sql: member.member.email may hold personal data: register it in cella.personal, or comment it \'not personal: why\'',
  ])
  const declared = await check({
    member: table + `
      INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
        ('member', 'member', 'name', 'profile', 'address', 'member'),
        ('member', 'member', 'email', 'contact', 'address', 'member');
      COMMENT ON COLUMN member.member.address IS 'not personal: a pseudonym';`,
  })
  assert.deepEqual([declared.errors, undeclared(declared.found)], [[], []])
  const added = await check({ member: table + `ALTER TABLE member.member ADD COLUMN phone text;` })
  assert.match(undeclared(added.found).join('\n'), /member.member.phone may hold personal data/)
  const foreign = await check({ invoice: `INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES ('member', 'member', 'name', 'contact', 'address', 'invoice');` })
  assert.match(foreign.errors.join('\n'), /registers member.member.name as personal: a feat registers only its own schema's columns/)
})

test('the SQL check collects the literal guard, with its function, and cites rows, each cite with its power', async () => {
  const { errors, found } = await check({
    member: `INSERT INTO cella.guard (op, fn, owner) VALUES ('member:member:profile', 'member.own(jsonb)', 'member');`,
    'member-motion': `INSERT INTO motion.cites (op, power, owner) VALUES ('member:member:admit', 'admit-member', 'member-motion');`,
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(found.guards, [{ op: 'member:member:profile', fn: 'member.own(jsonb)', owner: 'member' }])
  assert.deepEqual(found.cites, [{ op: 'member:member:admit', power: 'admit-member', owner: 'member-motion' }])
  const stances = await check({ motion: `INSERT INTO motion.stance_power (op, power, owner) VALUES ('motion:motion:vote', 'vote', 'motion');` })
  assert.deepEqual([stances.errors, stances.found.stances], [[], [{ op: 'motion:motion:vote', power: 'vote', owner: 'motion' }]])
})

test('a seat is no check: an action a seat allows names the power its members hold, and check seat is refused', () => {
  const seat = covered([op('motion:motion:propose', null, null, 'seat')], { guards: [{ op: 'motion:motion:propose', owner: 'membership-motion' }], cites: [] })
  assert.match(seat[0], /motion:motion:propose checks seat, which is no check: .* name the power, as propose or discuss/)
  const both = covered([op('motion:motion:propose', 'propose', null, 'seat')], { guards: [], cites: [] })
  assert.match(both[0], /motion:motion:propose checks seat, which is no check/)
  assert.deepEqual(covered([op('motion:motion:propose', 'propose')], { guards: [], cites: [] }), [])
})

test('check link is refused on any op but the membership feat\'s acceptance of an invitation', () => {
  const accept = op('membership:member:accept', null, null, 'link')
  assert.deepEqual(covered([accept], { guards: [{ op: 'membership:member:accept', owner: 'membership' }], cites: [] }), [])
  const other = covered([op('member:member:profile', null, null, 'link')], { guards: [], cites: [] })
  assert.match(
    other[0],
    /member:member:profile checks link, which only the membership feat's acceptance of an invitation declares: its authority is the link its invitation made, and any other write needs a power/,
  )
})

test('enacted reads the powers a pack\'s legal mandates grant from its rows, as tools/legal.mjs reads them, and a repeal grants none', () => {
  const pack = 'apps/org/core/feats/policy/server/drivers/pg/002-scop-sarl-fr.sql'
  const sql = `SELECT policy.enact('scop-sarl-fr', 'keep-profile', 'person', 'keep-profile', 'holder', 'to keep their own profile', 'GDPR art. 16');
SELECT policy.enact('scop-sarl-fr', 'keep-profile-repealed', 'person', NULL, 'holder', 'nothing', 'GDPR art. 16', '2030-01-01', NULL, 'scop-sarl-fr:keep-profile');`
  assert.deepEqual(enacted(rows(sql, pack).rows), [
    { power: 'keep-profile', scope: 'holder', fixture: 'scop-sarl-fr\'s law', motion: null, file: pack },
  ])
  assert.deepEqual(enacted(rows('SELECT 1;', pack).rows), [])
})

test('a power no mandate, collective mandate or legal mandate a fixture adopts grants is refused, but a stance\'s', () => {
  const motion = (closed, ...wordings) => ({
    id: 'm-1',
    closed,
    action: wordings.map((wording) => ({ kind: 'policy', args: { kind: 'mandate', wording } })),
  })
  const grants = mandates([
    motion('2021-03-01', 'The {role: finance} role holds {power: issue-invoice}, up to {limit: 3 000 €} a write', 'The members of the {members: ag} circle hold {power: draw-account}, over the records of its {scope: holder} alone'),
    motion(undefined, 'The {circle: ag} circle holds {power: admit-member}, by motion'),
    { id: 'm-2', closed: '2021-03-01', action: [{ kind: 'policy', args: { kind: 'rule', wording: 'A {power: pay-supplier} is no mandate' } }] },
  ], 'lanterne')
  assert.deepEqual(grants.map((g) => [g.power, g.scope]), [['issue-invoice', null], ['draw-account', 'holder']])
  assert.deepEqual(granted([op('invoice:invoice:issue', 'issue-invoice'), op('account:account:draw', 'draw-account')], grants), [])

  const [open] = granted([op('membership:member:admit', 'admit-member')], grants)
  assert.match(open, /membership:member:admit needs admit-member, which no mandate, collective mandate or legal mandate grants in lanterne/)
  assert.match(granted([op('transaction:transaction:pay', 'pay-supplier')], grants)[0], /needs pay-supplier, which no mandate/)
  assert.match(granted([op('invoice:invoice:issue', 'issue-invoice')], [])[0], /grants in no fixture/)

  const stance = op('motion:stance:give', 'vote')
  assert.deepEqual(granted([stance], grants, [{ op: 'motion:stance:give', power: 'vote', owner: 'motion' }]), [])
  assert.deepEqual(granted([op('membership-motion:scope:found', null, null, 'first')], grants), [])
})

test('every op a mandate scoped to its holder covers registers whose record it concerns, but those listed, a list that only shrinks', () => {
  const holder = [
    { power: 'log-time', scope: 'holder', fixture: 'lanterne', motion: 'm-1' },
    { power: 'keep-profile', scope: 'holder', fixture: 'scop-sarl-fr\'s law', motion: null },
    { power: 'approve-time', scope: 'own', fixture: 'lanterne', motion: 'm-1' },
  ]
  const log = op('timesheet:entry:log', 'log-time')
  const correct = op('timesheet:entry:correct', 'log-time')
  const profile = op('person:person:profile', 'keep-profile')
  const approve = op('timesheet:period:approve', 'approve-time')
  const own = [{ op: 'timesheet:entry:log', fn: 'timesheet.whose(jsonb)', owner: 'timesheet' }, { op: 'person:person:profile', fn: 'circle_person.whose_person(jsonb)', owner: 'circle-person' }]
  const why = new Map([['timesheet:entry:correct', 'its payload names only its entry']])
  const actors = [{ op: 'timesheet:entry:correct', owner: 'timesheet', at: 'apps/org/feats/timesheet/server/drivers/pg/011-own.sql' }]
  assert.deepEqual(unregistered([log, correct, profile, approve], holder, own, why, [], actors), [])
  assert.match(unregistered([log, correct], holder, own, why)[0], /tools\/whose.mjs: lists timesheet:entry:correct, which its slice does not register as its actor's own: register it by circle.lets_actor_own/)
  assert.match(unregistered([log], holder, own, new Map(), [], actors)[0], /011-own.sql: registers timesheet:entry:correct as its actor's own by circle.lets_actor_own, which tools\/whose.mjs does not list/)
  const [open] = unregistered([log, correct, profile, approve], holder, own)
  assert.match(open, /timesheet:entry:correct needs log-time, which lanterne grants scoped to its holder, but registers no person its record concerns: register whose it is by circle.lets_own/)
  const [law] = unregistered([profile], holder, [])
  assert.match(law, /person:person:profile needs keep-profile, which scop-sarl-fr's law grants scoped to its holder/)
  assert.deepEqual(unregistered([approve], holder, []), [], 'a mandate scoped to its own circle needs no person')
  const stance = op('motion:stance:give', 'log-time')
  assert.deepEqual(unregistered([stance], holder, [], new Map(), [{ op: 'motion:stance:give', power: 'log-time', owner: 'motion' }]), [], 'a stance\'s power is its procedure\'s')
  assert.match(unregistered([log, correct], holder, [...own, { op: 'timesheet:entry:correct', fn: 'timesheet.whose(jsonb)', owner: 'timesheet' }], why)[0], /tools\/whose.mjs: lists timesheet:entry:correct, which registers whose record it concerns by circle.lets_own: strike it/)
  assert.match(unregistered([log, op('timesheet:entry:correct', 'approve-time')], holder, own, why)[0], /lists timesheet:entry:correct, which no mandate scoped to its holder covers: strike it/)
  assert.match(unregistered([log], holder, own, why)[0], /lists timesheet:entry:correct, which no commands.ts declares/)
})

test('the SQL check reads each circle.lets_own, by a literal op or the words it selects from, under its own name', async () => {
  const one = await check({ invoice: "SELECT circle.lets_own('invoice:invoice:pay', 'invoice.whose(jsonb)', 'invoice');" })
  assert.deepEqual(one.found.own?.map((r) => [r.op, r.fn, r.owner]), [['invoice:invoice:pay', 'invoice.whose(jsonb)', 'invoice']])
  const words = await check({ member: "SELECT circle.lets_own(op, 'member.whose(jsonb)', 'member') FROM unnest(ARRAY['member:member:withdraw', 'member:member:apply']) AS op;" })
  assert.deepEqual(words.found.own?.map((r) => r.op), ['member:member:withdraw', 'member:member:apply'])
  const other = await check({ invoice: "SELECT circle.lets_own('invoice:invoice:pay', 'invoice.whose(jsonb)', 'member');" })
  assert.match(other.errors.join('\n'), /registers by circle.lets_own as member, not as itself, invoice/)
  const actors = await check({ invoice: "SELECT circle.lets_actor_own('invoice:invoice:pay', 'invoice');" })
  assert.deepEqual(actors.found.actors?.map((r) => [r.op, r.owner]), [['invoice:invoice:pay', 'invoice']])
  const stray = await check({ invoice: "SELECT circle.lets_actor_own('invoice:invoice:pay', 'member');" })
  assert.match(stray.errors.join('\n'), /registers by circle.lets_actor_own as member, not as itself, invoice/)
})

test('every table of a feat or a graft names its owning circle, keyed into core\'s circles, or is a registry', async () => {
  const owned = 'CREATE TABLE invoice.invoice (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);'
  const ok = await check({ 'core/feats/circle': 'CREATE SCHEMA circle; CREATE TABLE circle.circle (id text PRIMARY KEY);', invoice: owned })
  assert.deepEqual([ok.errors, unowned(ok.found)], [[], []])
  const bare = await check({ invoice: 'CREATE TABLE invoice.invoice (id text PRIMARY KEY); CREATE TABLE invoice.part PARTITION OF invoice.invoice FOR VALUES IN (\'x\');' })
  assert.deepEqual(unowned(bare.found), [
    "apps/org/feats/invoice/server/drivers/pg/001.sql: invoice.invoice names no owning circle: give it circle text NOT NULL REFERENCES circle.circle, or comment it 'registry: why'",
  ])
  const loose = await check({ invoice: 'CREATE TABLE invoice.invoice (circle text REFERENCES circle.circle, id text PRIMARY KEY);' })
  assert.equal(unowned(loose.found).length, 1, 'a circle that may be null names no owner')
  const registry = await check({ invoice: `CREATE TABLE invoice.kind (id text PRIMARY KEY); COMMENT ON TABLE invoice.kind IS 'registry: the kinds, the same in every scope';` })
  assert.deepEqual(unowned(registry.found), [])
  const foreign = await check({ invoice: 'CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, member text REFERENCES member.member);' })
  assert.match(foreign.errors.join('\n'), /holds a foreign key into member.member: no foreign key crosses a feat/)
  assert.doesNotMatch(foreign.errors.join('\n'), /into circle.circle/)
  const party = await check({ motion: `CREATE TABLE motion.party (grantee text NOT NULL REFERENCES circle.grantee); COMMENT ON TABLE motion.party IS 'registry: a procedure''s parties';` })
  assert.deepEqual(party.errors, [], 'a grantee is the other key out of a schema')
})

test('a feat and a graft name a core person as they name a circle, and reach no further into the people', async () => {
  const people = 'CREATE SCHEMA person; CREATE TABLE person.person (address text PRIMARY KEY); CREATE TABLE person.device (key bytea PRIMARY KEY);'
  const core = { 'core/feats/circle': 'CREATE SCHEMA circle; CREATE TABLE circle.circle (id text PRIMARY KEY);', 'core/feats/person': people }
  const named = await check({ ...core,
    invoice: 'CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, id text PRIMARY KEY, author text REFERENCES person.person);\nCREATE FUNCTION invoice.named(who text) RETURNS boolean LANGUAGE sql STABLE RETURN EXISTS (SELECT FROM person.person p WHERE p.address = who);',
    'invoice-member': 'CREATE SCHEMA invoice_member; CREATE TABLE invoice_member.payer (circle text NOT NULL REFERENCES circle.circle, invoice text, payer text REFERENCES person.person);' })
  assert.deepEqual(named.errors, [])
  const device = await check({ ...core, invoice: 'CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, key bytea REFERENCES person.device);' })
  assert.match(device.errors.join('\n'), /holds a foreign key into person.device: no foreign key crosses a feat/)
  const outside = await check({ ...core, invoice: 'CREATE FUNCTION invoice.voted() RETURNS boolean LANGUAGE sql STABLE RETURN EXISTS (SELECT FROM motion.motion);' })
  assert.match(outside.errors.join('\n'), /reads motion.motion: motion is outside/)
})

test('an action with no fold is refused, and one a graft folds is not', async () => {
  const ops = [op('invoice:invoice:issue', 'issue-invoice'), op('invoice:invoice:send')]
  const { found } = await check({
    invoice: `CREATE FUNCTION invoice.fold_issue(entry jsonb) RETURNS void LANGUAGE sql BEGIN ATOMIC SELECT 1; END;
SELECT cella.lets_fold('invoice:invoice:issue', 1, 'invoice.fold_issue(jsonb)', 'invoice');`,
  })
  const [e, ...rest] = unfolded(ops, found.folds ?? [])
  assert.deepEqual(rest, [])
  assert.match(e, /invoice:invoice:send has no fold: register how its entry applies to the state before it, by cella.lets_fold/)
  assert.deepEqual(unfolded(ops, [...found.folds, { op: 'invoice:invoice:send', version: 1, fn: 'invoice_member.fold_send(jsonb)', owner: 'invoice-member' }]), [])
})

test('no migration drops the cella extension, the notary\'s neither: the notary changes by its upgrade', async () => {
  for (const [owner, sql] of [['invoice', 'DROP EXTENSION cella CASCADE;'], ['invoice-member', 'DROP EXTENSION IF EXISTS cella;'], ['core/notary', 'DROP EXTENSION cella;\nCREATE EXTENSION cella;']]) {
    const { errors } = await check({ [owner]: sql })
    assert.match(errors.join('\n'), /drops the cella extension: the notary changes by its upgrade, ALTER EXTENSION cella UPDATE, never by a drop/, owner)
  }
  const upgrade = await check({ 'core/notary': 'ALTER EXTENSION cella UPDATE;' })
  assert.deepEqual(upgrade.errors, [])
})

test('a migration writes no log entry: it calls no function that appends and writes no cella.log, the notary\'s neither', async () => {
  const migration = /a migration writes no log entry; it changes schemas outside the notary, and data enters by the app's commands/
  for (const [owner, sql, what] of [
    ['invoice', `SELECT cella.submit('invoice:invoice:issue', '{}'::jsonb, 'p1', '{}'::jsonb);`, 'calls cella.submit'],
    ['invoice-member', `SELECT cella.begin('invoice:invoice:issue', 'p1', '\\x00'::bytea);`, 'calls cella.begin'],
    ['core/notary', `DO $$ BEGIN PERFORM cella.follow('invoice:invoice:send', '{}'::jsonb, 1); END $$;`, 'calls cella.follow'],
    ['core/notary', `INSERT INTO cella.log (n, op) VALUES (1, 'invoice:invoice:issue');`, 'writes cella.log'],
    ['core/notary', `WITH n AS (SELECT 1) SELECT * FROM n, LATERAL (SELECT cella.forgo('invoice:invoice:send', 1, 'none')) f;`, 'calls cella.forgo'],
  ]) {
    const { errors } = await check({ [owner]: sql })
    assert.ok(errors.some((e) => e.includes(`${what}: `) && migration.test(e)), `${owner}: ${sql}\n${errors.join('\n')}`)
  }
  for (const [owner, body] of [
    ['invoice', `CREATE FUNCTION invoice.resend() RETURNS bigint LANGUAGE sql AS $$ SELECT cella.forgo('invoice:invoice:send', 1, 'none') $$;`],
    ['invoice', `CREATE FUNCTION invoice.resend() RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM cella.submit('invoice:invoice:send', '{}'::jsonb, 'p1', '{}'::jsonb); END $$;`],
    ['invoice-member', `CREATE FUNCTION invoice_member.resend() RETURNS bigint LANGUAGE sql BEGIN ATOMIC SELECT cella.follow('invoice:invoice:send', '{}'::jsonb, 1); END;`],
  ]) {
    const { errors } = await check({ [owner]: body })
    assert.match(errors.join('\n'), /makes invoice(_member)?\.resend, which calls cella\.(forgo|submit|follow): only the app's write appends to the log/, body)
    assert.doesNotMatch(errors.join('\n'), migration, 'a function made is no entry written')
  }
  const notary = await check({ 'core/notary': [
    `CREATE FUNCTION cella.resend(op text) RETURNS bigint LANGUAGE sql AS $$ SELECT cella.forgo(op, 1, 'none') $$;`,
    `REVOKE EXECUTE ON FUNCTION cella.follow(text, jsonb, bigint) FROM PUBLIC;`,
    `GRANT EXECUTE ON FUNCTION cella.submit(text, jsonb, text, jsonb) TO cella_app;`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cella_app') THEN CREATE ROLE cella_app LOGIN; END IF; END $$;`,
  ].join('\n') })
  assert.deepEqual(notary.errors.filter((e) => /log entry|appends to the log/.test(e)), [], 'the notary\'s own functions append, and a grant on them calls nothing')
})

test('a slice\'s SQL reads no clock and no randomness, in a guard or a migration: it reads cella.verdict_date()', async () => {
  const guard = (body) => `CREATE FUNCTION invoice.due(payload jsonb) RETURNS boolean LANGUAGE sql STABLE RETURN ${body};`
  for (const [body, refused] of [['now() > now()', /calls now\(\): guards read cella.verdict_date\(\), never the clock or randomness/], ['current_date > current_date', /reads current_date: guards read cella.verdict_date\(\), never the clock/], ['random() > 0.5', /calls random\(\): guards read cella.verdict_date\(\), never the clock or randomness/]]) {
    for (const owner of ['invoice', 'invoice-member']) {
      const { errors } = await check({ [owner]: guard(body).replaceAll('invoice.', owner === 'invoice' ? 'invoice.' : 'invoice_member.') })
      assert.match(errors.join('\n'), refused, `${owner}: ${body}`)
    }
  }
  const plpgsql = await check({ invoice: `CREATE FUNCTION invoice.stamp() RETURNS date LANGUAGE plpgsql AS $$ BEGIN RETURN pg_catalog.now()::date; END $$;` })
  assert.match(plpgsql.errors.join('\n'), /calls pg_catalog.now\(\)/, 'a PL/pgSQL body is read statement by statement')
  const verdict = await check({ invoice: guard('cella.verdict_date() > \'2026-01-01\'::date') })
  assert.deepEqual(verdict.errors, [])
})

test('a slice\'s SQL holds no DO block and sets no search_path: the check cannot see into either', async () => {
  for (const owner of ['invoice', 'invoice-member']) {
    const block = await check({ [owner]: `DO $$ BEGIN INSERT INTO invoice.invoice VALUES (1); END $$;` })
    assert.match(block.errors.join('\n'), /holds a DO block, which the SQL check cannot see into; write a function/, owner)
  }
  const path = await check({ invoice: 'SET search_path = invoice, public;' })
  assert.match(path.errors.join('\n'), /sets search_path: every name is qualified instead/)
})

test('a slice\'s function is LANGUAGE sql or plpgsql, and nothing else', async () => {
  const python = await check({ invoice: `CREATE FUNCTION invoice.total(n integer) RETURNS integer LANGUAGE plpython3u AS $$ return n $$;` })
  assert.match(python.errors.join('\n'), /invoice.total is LANGUAGE plpython3u; a feat's SQL is sql or plpgsql/)
  const c = await check({ 'invoice-member': `CREATE FUNCTION invoice_member.link(text) RETURNS text LANGUAGE c AS 'link', 'link';` })
  assert.match(c.errors.join('\n'), /invoice_member.link is LANGUAGE c/)
})

test('a slice\'s SQL file that does not parse is refused, and read no further', async () => {
  const { errors } = await check({ invoice: 'CREATE TABEL invoice.invoice (id text);' })
  assert.equal(errors.length, 1)
  assert.match(errors[0], /apps\/org\/feats\/invoice\/server\/drivers\/pg\/001.sql: does not parse: syntax error at or near "TABEL"/)
})

test('a slice\'s SQL sits directly in its pg driver, an app\'s core SQL in its core/sql/, and none anywhere else on the tree', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-placed-'))
  const put = (path, text = 'SELECT 1;') => {
    mkdirSync(join(repo, path, '..'), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  try {
    put('apps/org/app.toml', 'name = "org"\n')
    put('apps/org/core/sql/001.sql')
    put('apps/org/core/feats/circle/server/drivers/pg/001.sql')
    put('apps/org/core/grafts/circle-policy/server/drivers/pg/001.sql')
    put('apps/org/feats/invoice/feat.toml', 'name = "invoice"\n')
    put('apps/org/feats/invoice/server/drivers/pg/001.sql')
    put('apps/org/grafts/invoice-member/server/drivers/pg/001.sql')
    put('apps/org/core/notary/cella.control', '')
    put('apps/org/core/notary/sql/cella--1.0.sql')
    put('apps/org/feats/invoice/node_modules/pkg/seed.sql')
    assert.deepEqual(placed(repo, ['apps/org']), [])

    put('apps/org/feats/invoice/src/models/schema.sql')
    put('apps/org/feats/invoice/server/drivers/pg/old/001.sql')
    put('apps/org/feats/invoice/server/drivers/001.sql')
    put('apps/org/feats/invoice/core/sql/001.sql')
    put('apps/org/feats/invoice/sql/001.sql')
    put('apps/org/grafts/invoice-member/sql/001.sql')
    put('apps/org/core/feats/circle/sql/001.sql')
    put('apps/org/core/grafts/circle-policy/sql/001.sql')
    assert.deepEqual(placed(repo, ['apps/org']).sort(), [
      'apps/org/core/feats/circle/sql: a slice\'s folders are its layers, its SQL in its pg driver, server/drivers/pg/, and a sql/ directory sits only in an app\'s core/ or beside an extension\'s control file (architecture/package.md, "Laid out")',
      'apps/org/core/grafts/circle-policy/sql: a slice\'s folders are its layers, its SQL in its pg driver, server/drivers/pg/, and a sql/ directory sits only in an app\'s core/ or beside an extension\'s control file (architecture/package.md, "Laid out")',
      'apps/org/feats/invoice/core/sql: a slice\'s folders are its layers, its SQL in its pg driver, server/drivers/pg/, and a sql/ directory sits only in an app\'s core/ or beside an extension\'s control file (architecture/package.md, "Laid out")',
      'apps/org/feats/invoice/server/drivers/001.sql: a slice\'s SQL sits in its pg driver, server/drivers/pg/, where the SQL check reads it (architecture/package.md, "Laid out")',
      'apps/org/feats/invoice/server/drivers/pg/old/001.sql: a slice\'s SQL sits in its pg driver, server/drivers/pg/, where the SQL check reads it (architecture/package.md, "Laid out")',
      'apps/org/feats/invoice/sql: a slice\'s folders are its layers, its SQL in its pg driver, server/drivers/pg/, and a sql/ directory sits only in an app\'s core/ or beside an extension\'s control file (architecture/package.md, "Laid out")',
      'apps/org/feats/invoice/src/models/schema.sql: a slice\'s SQL sits in its pg driver, server/drivers/pg/, where the SQL check reads it (architecture/package.md, "Laid out")',
      'apps/org/grafts/invoice-member/sql: a slice\'s folders are its layers, its SQL in its pg driver, server/drivers/pg/, and a sql/ directory sits only in an app\'s core/ or beside an extension\'s control file (architecture/package.md, "Laid out")',
    ])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a plugin holds no SQL, in a sql/ directory or anywhere else in it', () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-placed-'))
  const put = (path, text = 'SELECT 1;') => {
    mkdirSync(join(repo, path, '..'), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  try {
    put('apps/org/app.toml', 'name = "org"\n')
    put('apps/org/feats/task/feat.toml', 'name = "task"\n')
    put('apps/org/feats/event/feat.toml', 'name = "event"\n')
    put('apps/org/plugins/task-event/ts/src/index.ts', 'export {}\n')
    assert.deepEqual(placed(repo, ['apps/org']), [])

    put('apps/org/plugins/task-event/sql/001.sql')
    put('apps/org/plugins/task-event/ts/src/seed.sql')
    assert.deepEqual(placed(repo, ['apps/org']).sort(), [
      'apps/org/plugins/task-event/sql: a plugin holds no SQL; a tie that must remember is a graft, in grafts/ (architecture/grafts.md, "Graft or plugin")',
      'apps/org/plugins/task-event/ts/src/seed.sql: a plugin holds no SQL; a tie that must remember is a graft, in grafts/ (architecture/grafts.md, "Graft or plugin")',
    ])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a slice reads neither a peer feat\'s schema nor a graft\'s of equal or higher order', async () => {
  const reads = (schema, what) => `CREATE FUNCTION ${schema}.seen() RETURNS boolean LANGUAGE sql STABLE RETURN EXISTS (SELECT FROM ${what});`
  const peer = await check({ invoice: reads('invoice', 'member.member') })
  assert.match(peer.errors.join('\n'), /reads member.member: member is outside/)
  const lower = await check({ 'invoice-member': 'SELECT 1;', 'circle-invoice-member': reads('circle_invoice_member', 'invoice_member.link') })
  assert.deepEqual(lower.errors, [], 'a graft reads the lower-order grafts it builds on')
  const higher = await check({ 'invoice-member': reads('invoice_member', 'circle_invoice_member.roll'), 'circle-invoice-member': 'SELECT 1;' })
  assert.match(higher.errors.join('\n'), /reads circle_invoice_member.roll: circle_invoice_member is outside/)
  const beside = await check({ 'invoice-member': reads('invoice_member', 'circle_member.seat'), 'circle-member': 'SELECT 1;' })
  assert.match(beside.errors.join('\n'), /reads circle_member.seat: circle_member is outside/)
  const byFeat = await check({ invoice: reads('invoice', 'invoice_member.link'), 'invoice-member': 'SELECT 1;' })
  assert.match(byFeat.errors.join('\n'), /reads invoice_member.link: invoice_member is outside/, 'a feat reads no graft that joins it')
})

test('an on: cause is one a cella.lets_follow of the reacting slice\'s own registers', async () => {
  const { errors, found } = await check({ 'invoice-member': `SELECT cella.lets_follow('member:member:admit', 'invoice:invoice:issue', 'invoice-member');` })
  assert.deepEqual(errors, [])
  const file = 'apps/org/grafts/invoice-member/src/handlers/admit.ts'
  const text = "export const reaction = {\n  on: {\n    'member:member:admit': issue,\n    'member:member:exclude': issue,\n  },\n}\n"
  const [e, ...rest] = unfollowed([{ file, owner: 'invoice-member', text }], found.follows)
  assert.deepEqual(rest, [])
  assert.match(e, /handlers\/admit\.ts: reacts to member:member:exclude, which no cella\.lets_follow of invoice-member's lets an effect follow/)
  // A row another slice registers lets none of this one's effects follow.
  assert.equal(unfollowed([{ file, owner: 'invoice', text }], found.follows).length, 2)
})

test('an amount sits on a table that carries its currency, or reaches one by a foreign key', async () => {
  const circle = 'CREATE SCHEMA circle; CREATE TABLE circle.circle (id text PRIMARY KEY);'
  const carried = `CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, id text PRIMARY KEY, currency char(3) NOT NULL DEFAULT cella.base(), total cella.amount NOT NULL);
CREATE TABLE invoice.line (circle text NOT NULL REFERENCES circle.circle, invoice text NOT NULL REFERENCES invoice.invoice, amount cella.amount NOT NULL);
CREATE TABLE invoice.payment (circle text NOT NULL REFERENCES circle.circle, invoice text NOT NULL);
ALTER TABLE invoice.payment ADD COLUMN amount cella.amount NOT NULL, ADD CONSTRAINT paid FOREIGN KEY (invoice) REFERENCES invoice.invoice;`
  const ok = await check({ 'core/feats/circle': circle, invoice: carried })
  assert.deepEqual(unpriced(ok.found), [], 'a document carries its currency, and its lines and payments reach it')
  const bare = await check({
    'core/feats/circle': circle,
    invoice: `CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, id text PRIMARY KEY,
  total cella.amount NOT NULL);
CREATE TABLE invoice.note (circle text NOT NULL REFERENCES circle.circle, invoice text REFERENCES invoice.invoice, amount cella.amount);`,
  })
  assert.deepEqual(unpriced(bare.found), [
    'apps/org/feats/invoice/server/drivers/pg/001.sql:2: invoice.invoice.total is an amount on a table that reaches no currency: give the table currency char(3) NOT NULL DEFAULT cella.base(), or a foreign key into the document that carries one',
    'apps/org/feats/invoice/server/drivers/pg/001.sql:3: invoice.note.amount is an amount on a table that reaches no currency: give the table currency char(3) NOT NULL DEFAULT cella.base(), or a foreign key into the document that carries one',
  ])
  const loose = await check({ 'core/feats/circle': circle, invoice: 'CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, currency integer, total cella.amount NOT NULL); CREATE TABLE invoice.bill (circle text NOT NULL REFERENCES circle.circle, currency char(3), total cella.amount NOT NULL); CREATE TABLE invoice.note (circle text NOT NULL REFERENCES circle.circle, currency char(1) NOT NULL, total cella.amount NOT NULL);' })
  assert.equal(unpriced(loose.found).length, 3, 'a currency that is no three-letter code, or may be null, carries none')
  const core = await check({ 'core/feats/circle': `${circle} CREATE TABLE circle.mandate (id text PRIMARY KEY, "limit" cella.amount);` })
  assert.equal(unpriced(core.found).length, 1, 'a core feat\'s amount is held to it too')
})

test('a table carrying no currency reaches one document\'s, never two', async () => {
  const circle = 'CREATE SCHEMA circle; CREATE TABLE circle.circle (id text PRIMARY KEY);'
  const documents = `CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, id text PRIMARY KEY, currency char(3) NOT NULL DEFAULT cella.base(), total cella.amount NOT NULL);
CREATE TABLE invoice.credit (circle text NOT NULL REFERENCES circle.circle, id text PRIMARY KEY, currency char(3) NOT NULL DEFAULT cella.base(), total cella.amount NOT NULL);
`
  const two = await check({
    'core/feats/circle': circle,
    invoice: `${documents}CREATE TABLE invoice.offset (circle text NOT NULL REFERENCES circle.circle, invoice text NOT NULL REFERENCES invoice.invoice, credit text NOT NULL REFERENCES invoice.credit, amount cella.amount NOT NULL);`,
  })
  assert.deepEqual(unpriced(two.found), [
    "apps/org/feats/invoice/server/drivers/pg/001.sql:3: invoice.offset.amount is an amount on a table whose keys reach 2 documents' currencies, invoice.invoice and invoice.credit, so it could name either: give the table its own currency char(3) NOT NULL DEFAULT cella.base(), or key it to one document",
  ])
  const own = await check({
    'core/feats/circle': circle,
    invoice: `${documents}CREATE TABLE invoice.offset (circle text NOT NULL REFERENCES circle.circle, invoice text NOT NULL REFERENCES invoice.invoice, credit text NOT NULL REFERENCES invoice.credit, currency char(3) NOT NULL DEFAULT cella.base(), amount cella.amount NOT NULL);
CREATE TABLE invoice.line (circle text NOT NULL REFERENCES circle.circle, invoice text NOT NULL REFERENCES invoice.invoice, amount cella.amount NOT NULL);
CREATE TABLE invoice.share (circle text NOT NULL REFERENCES circle.circle, line bigint, amount cella.amount NOT NULL, FOREIGN KEY (line) REFERENCES invoice.line);`,
  })
  assert.deepEqual(unpriced(own.found), [], 'a table carrying its own currency, a line keyed to one document and a share keyed to the line each name one')
})

test('a fold writing an amount from its entry reads the entry\'s currency', async () => {
  const circle = 'CREATE SCHEMA circle; CREATE TABLE circle.circle (id text PRIMARY KEY);'
  const tables = `CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, id text PRIMARY KEY, currency char(3) NOT NULL DEFAULT cella.base(), total cella.amount, note text);
CREATE TABLE invoice.payment (circle text NOT NULL REFERENCES circle.circle, invoice text NOT NULL REFERENCES invoice.invoice, amount cella.amount);
`
  const bare = await check({
    'core/feats/circle': circle,
    invoice: `${tables}CREATE FUNCTION invoice.fold_issue(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO invoice.invoice (id, total) SELECT entry -> 'payload' ->> 'invoice', cella.amount((entry -> 'payload' ->> 'total')::bigint);
END;
-- A payment, in its invoice's 'currency' as a comment says, which no code reads.
CREATE FUNCTION invoice.fold_pay(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO invoice.payment (invoice, amount) VALUES (entry -> 'payload' ->> 'invoice', cella.amount((entry -> 'payload' ->> 'amount')::bigint));
END
$$;
CREATE FUNCTION invoice.fold_raise(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  UPDATE invoice.invoice SET total = cella.amount((entry -> 'payload' ->> 'total')::bigint) WHERE id = entry -> 'payload' ->> 'invoice';
END;
SELECT cella.lets_fold('invoice:invoice:issue', 1, 'invoice.fold_issue(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:pay', 1, 'invoice.fold_pay(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:raise', 1, 'invoice.fold_raise(jsonb)', 'invoice');`,
  })
  assert.deepEqual(uncarried(bare.found).map((e) => e.split(' from its entry')[0]), [
    'apps/org/feats/invoice/server/drivers/pg/001.sql:3: invoice.fold_issue(jsonb), the fold of invoice:invoice:issue, writes invoice.invoice.total',
    'apps/org/feats/invoice/server/drivers/pg/001.sql:8: invoice.fold_pay(jsonb), the fold of invoice:invoice:pay, writes invoice.payment.amount',
    'apps/org/feats/invoice/server/drivers/pg/001.sql:13: invoice.fold_raise(jsonb), the fold of invoice:invoice:raise, writes invoice.invoice.total',
  ])
  assert.match(uncarried(bare.found)[0], /reads no currency: carry the document's currency in the payload and read it/)
  const carried = await check({
    'core/feats/circle': circle,
    invoice: `${tables}CREATE FUNCTION invoice.fold_issue(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO invoice.invoice (id, currency, total) SELECT p ->> 'invoice', coalesce(p ->> 'currency', cella.base()), cella.amount((p ->> 'total')::bigint)
  FROM (SELECT entry -> 'payload' AS p) x;
END;
CREATE FUNCTION invoice.fold_note(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  UPDATE invoice.invoice SET note = entry -> 'payload' ->> 'note', total = NULL WHERE id = entry -> 'payload' ->> 'invoice';
END;
CREATE FUNCTION invoice.fold_kept(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO invoice.payment (invoice, amount) VALUES (entry -> 'payload' ->> 'invoice', CASE WHEN entry ? 'kept' THEN NULL::cella.amount END);
END
$$;
SELECT cella.lets_fold('invoice:invoice:issue', 1, 'invoice.fold_issue(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:note', 1, 'invoice.fold_note(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:keep', 1, 'invoice.fold_kept(jsonb)', 'invoice');`,
  })
  assert.deepEqual(uncarried(carried.found), [], 'a fold reading its entry\'s currency, one writing no amount, and one setting an amount only to NULL, as a commitment kept instead, pass')
})

test('a fold\'s currency is its entry\'s, and binds the row or the document', async () => {
  const circle = 'CREATE SCHEMA circle; CREATE TABLE circle.circle (id text PRIMARY KEY);'
  const tables = `CREATE TABLE invoice.invoice (circle text NOT NULL REFERENCES circle.circle, id text PRIMARY KEY, year integer UNIQUE, currency char(3) NOT NULL DEFAULT cella.base(), total cella.amount);
CREATE TABLE invoice.payment (circle text NOT NULL REFERENCES circle.circle, invoice text NOT NULL REFERENCES invoice.invoice, amount cella.amount);
`
  const folds = ['issue', 'pay', 'raise', 'redraft']
  const lets = folds.map((f) => `SELECT cella.lets_fold('invoice:invoice:${f}', 1, 'invoice.fold_${f}(jsonb)', 'invoice');`).join('\n')
  const wrong = await check({
    'core/feats/circle': circle,
    invoice: `${tables}CREATE FUNCTION invoice.fold_issue(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  seller jsonb := entry -> 'seller';
BEGIN
  INSERT INTO invoice.invoice (id, currency, total) VALUES (p ->> 'invoice', coalesce(seller ->> 'currency', cella.base()), cella.amount((p ->> 'total')::bigint));
END
$$;
CREATE FUNCTION invoice.fold_pay(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  said char(3) := p ->> 'currency';
BEGIN
  INSERT INTO invoice.payment (invoice, amount) VALUES (p ->> 'invoice', cella.amount((p ->> 'amount')::bigint));
END
$$;
CREATE FUNCTION invoice.fold_raise(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  UPDATE invoice.invoice SET total = cella.amount((entry -> 'payload' ->> 'total')::bigint)
  WHERE id = entry -> 'payload' ->> 'invoice' AND entry -> 'payload' ->> 'currency' IS NOT NULL;
END;
CREATE FUNCTION invoice.fold_redraft(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO invoice.invoice (id, year, currency, total)
  VALUES (entry -> 'payload' ->> 'invoice', (entry -> 'payload' ->> 'year')::integer, entry -> 'payload' ->> 'currency', cella.amount((entry -> 'payload' ->> 'total')::bigint))
  ON CONFLICT (year) DO UPDATE SET total = excluded.total;
END;
${lets}`,
  })
  const refused = uncarried(wrong.found)
  assert.deepEqual(refused.map((e) => e.split(': ')[1].split(',')[0]), ['invoice.fold_issue(jsonb)', 'invoice.fold_pay(jsonb)', 'invoice.fold_raise(jsonb)', 'invoice.fold_redraft(jsonb)'])
  assert.match(refused[0], /fold_issue.*reads its currency from another object than its entry/, 'a currency read from another object than its entry is none')
  assert.match(refused[1], /fold_pay.*writes invoice\.payment\.amount from its entry and reads its entry's currency, but neither writes it into invoice\.invoice\.currency nor compares it with invoice\.invoice's in a refusal/, 'a payment reading its currency into a variable it never compares binds nothing')
  assert.match(refused[2], /fold_raise.*writes invoice\.invoice\.total from its entry and reads its entry's currency, but neither writes it into invoice\.invoice\.currency/, 'an update of an amount reading its currency only in its WHERE binds nothing')
  assert.match(refused[3], /fold_redraft.*gives invoice\.invoice\.total its entry's amount in its upsert's update and keeps the row's currency/, 'an upsert whose update keeps the row\'s currency binds nothing')
  const fixed = await check({
    'core/feats/circle': circle,
    invoice: `${tables}CREATE FUNCTION invoice.fold_issue(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  INSERT INTO invoice.invoice (id, currency, total) VALUES (p ->> 'invoice', coalesce(p ->> 'currency', cella.base()), cella.amount((p ->> 'total')::bigint));
END
$$;
CREATE FUNCTION invoice.fold_pay(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  owed char(3);
BEGIN
  SELECT i.currency INTO owed FROM invoice.invoice i WHERE i.id = p ->> 'invoice';
  IF coalesce(p ->> 'currency', cella.base()) IS DISTINCT FROM owed THEN
    RAISE EXCEPTION 'invoice: entry % pays in %, but it is owed in %', entry ->> 'n', p ->> 'currency', owed;
  END IF;
  INSERT INTO invoice.payment (invoice, amount) VALUES (p ->> 'invoice', cella.amount((p ->> 'amount')::bigint));
END
$$;
CREATE FUNCTION invoice.fold_raise(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  UPDATE invoice.invoice SET total = cella.amount((entry -> 'payload' ->> 'total')::bigint), currency = entry -> 'payload' ->> 'currency'
  WHERE id = entry -> 'payload' ->> 'invoice';
END;
CREATE FUNCTION invoice.fold_redraft(entry jsonb) RETURNS void LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO invoice.invoice (id, year, currency, total)
  VALUES (entry -> 'payload' ->> 'invoice', (entry -> 'payload' ->> 'year')::integer, entry -> 'payload' ->> 'currency', cella.amount((entry -> 'payload' ->> 'total')::bigint))
  ON CONFLICT (year) DO UPDATE SET currency = excluded.currency, total = excluded.total;
END;
${lets}`,
  })
  assert.deepEqual(uncarried(fixed.found), [], 'a fold writing its entry\'s currency onto the row, one refusing an entry whose currency is not the document\'s, and an upsert setting it in its update too, pass')
  assert.deepEqual(Object.fromEntries([...amounted(fixed.found)].map(([op, ks]) => [op, ks.map((k) => `${k.key} ${k.column}`)])), {
    'invoice:invoice:issue': ['total invoice.invoice.total'],
    'invoice:invoice:pay': ['amount invoice.payment.amount'],
    'invoice:invoice:raise': ['total invoice.invoice.total'],
    'invoice:invoice:redraft': ['total invoice.invoice.total'],
  }, 'each fold\'s payload keys giving an amount, by op')
})
