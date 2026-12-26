// The SQL check's rule on owner-rights functions: a SECURITY DEFINER
// function a slice makes that returns rows reads past every policy, so it
// is declared in its comment, shared or keyed, and keeps what it
// declares: a shared one sums, or filters its rows by its reader's test;
// a keyed one matches its rows by its argument's digest. A definer
// function that returns a scalar, and an invoker one, take no declaration.
// A declared one is callable by the app alone, and whatever else calls
// it: it revokes EXECUTE from PUBLIC and grants it to cella_app.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkSql, definers, executes } from '../sql-check.mjs'

const table = `CREATE SCHEMA ledger;
CREATE TABLE ledger.line (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, member text, account text, amount bigint, digest bytea);
DROP POLICY circle ON ledger.line;
CREATE POLICY reads ON ledger.line FOR SELECT TO cella_app USING ((SELECT cella.sees('ledger')) OR circle = ANY ((SELECT cella.circles('ledger'))::text[]) OR member = cella.reader());
`

// The check's errors and the rules', the definer rule's unless others are
// asked, over one feat's migration.
async function check(sql, rules = [definers]) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-definers-'))
  try {
    const dir = join(repo, 'apps/org/feats/ledger/server/drivers/pg')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(repo, 'apps/org/feats/ledger/feat.toml'), 'name = "ledger"\n')
    writeFileSync(join(repo, 'apps/org/app.toml'), 'name = "org"\n')
    writeFileSync(join(dir, '001.sql'), table + sql)
    const found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [], foreign: [] }
    const errors = await checkSql(repo, ['apps/org'], new Set(['cella', 'ledger', 'circle']), found)
    return [...errors, ...rules.flatMap((r) => r(found))].join('\n')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const fn = (head, body, security = 'SECURITY DEFINER') =>
  `CREATE FUNCTION ledger.${head} LANGUAGE sql STABLE ${security} SET search_path = pg_catalog, pg_temp BEGIN ATOMIC ${body}; END;\n`

test('a definer function returning rows is refused unless declared, however it returns them', async () => {
  const lines = 'SELECT l.member, l.amount FROM ledger.line l'
  for (const head of ['lines() RETURNS TABLE (member text, amount bigint)', 'lines(OUT member text, OUT amount bigint)', 'lines() RETURNS SETOF ledger.line']) {
    assert.match(await check(fn(head, head.includes('SETOF') ? 'SELECT * FROM ledger.line' : lines)), /ledger.lines runs as its owner and returns rows, past every policy/, head)
  }
  const altered = `CREATE FUNCTION ledger.lines() RETURNS TABLE (member text) LANGUAGE sql STABLE BEGIN ATOMIC SELECT l.member FROM ledger.line l; END;
ALTER FUNCTION ledger.lines() SECURITY DEFINER SET search_path = pg_catalog, pg_temp;`
  assert.match(await check(altered), /ledger.lines runs as its owner and returns rows/)
})

test('a definer function returning a scalar, or an invoker one returning rows, takes no declaration', async () => {
  assert.equal(await check(fn('holds(who text) RETURNS boolean', 'SELECT EXISTS (SELECT FROM ledger.line l WHERE l.member = who AND who = cella.reader())')), '')
  assert.equal(await check(fn('lines() RETURNS TABLE (member text)', 'SELECT l.member FROM ledger.line l', 'SECURITY INVOKER')), '')
  const back = `${fn('lines() RETURNS TABLE (member text)', 'SELECT l.member FROM ledger.line l')}ALTER FUNCTION ledger.lines() SECURITY INVOKER;`
  assert.equal(await check(back), '')
})

test('a shared function that sums passes; one that shows whose a row is, outside a sum, does not', async () => {
  const sums = `${fn('totals(since date) RETURNS TABLE (account text, total bigint, members bigint)', 'SELECT l.account, sum(l.amount)::bigint, (SELECT count(DISTINCT m.member) FROM ledger.line m) FROM ledger.line l GROUP BY l.account')}
COMMENT ON FUNCTION ledger.totals(date) IS 'audience: shared by account: the coop''s totals by account';`
  assert.equal(await check(sums), '')
  const whose = `${fn('totals() RETURNS TABLE (member text, total bigint)', 'SELECT l.member, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.member')}
COMMENT ON FUNCTION ledger.totals() IS 'audience: shared by member: each member''s total';`
  assert.match(await check(whose), /ledger.totals is declared shared, but shows ledger.line.member, which says whose a row is/)
  const unnamed = `${fn('totals() RETURNS TABLE (account text, total bigint)', 'SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account')}
COMMENT ON FUNCTION ledger.totals() IS 'audience: shared by kind: by kind';`
  assert.match(await check(unnamed), /ledger.totals is declared shared by kind, which it neither returns nor takes/)
  const bare = `${fn('totals() RETURNS TABLE (account text, total bigint)', 'SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account')}
COMMENT ON FUNCTION ledger.totals() IS 'audience: shared by account';`
  assert.match(await check(bare), /ledger.totals runs as its owner and returns rows/, 'a declaration without its why is none')
})

test('each overload is held to its own declaration and its own body: one declared shares nothing of another', async () => {
  const sums = (sig) => fn(`totals(${sig}) RETURNS TABLE (account text, total bigint)`, 'SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account')
  const declared = (sig) => `COMMENT ON FUNCTION ledger.totals(${sig}) IS 'audience: shared by account: the coop''s totals by account';\n`
  const undeclared = await check(sums('text') + sums('text[]') + declared('text[]'))
  assert.match(undeclared, /ledger.totals runs as its owner and returns rows, past every policy/, 'totals(text) is undeclared though totals(text[]), made after it, is declared')
  assert.equal(await check(sums('text') + sums('text[]') + declared('text') + declared('text[]')), '', 'each overload declared, each passes')
  const whose = fn('totals(a text[]) RETURNS TABLE (member text, total bigint)', 'SELECT l.member, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.member')
  assert.match(
    await check(sums('text') + declared('text') + whose + "COMMENT ON FUNCTION ledger.totals(text[]) IS 'audience: shared by member: each member''s total';\n"),
    /ledger.totals is declared shared, but shows ledger.line.member/,
    'totals(text[])\'s own body is checked, not totals(text)\'s',
  )
})

test('a shared function that filters its rows by its reader\'s test passes, but not by cella.sees', async () => {
  const filtered = (test) => `${fn('lines(ref text) RETURNS TABLE (member text, amount bigint)', `SELECT l.member, l.amount FROM ledger.line l WHERE l.account = ref AND (${test})`)}
COMMENT ON FUNCTION ledger.lines(text) IS 'audience: shared: a share that needs the whole to divide';`
  assert.equal(await check(filtered(`(SELECT circle.whole()) OR l.circle = ANY ((SELECT cella.circles('ledger'))::text[]) OR l.member = cella.reader()`)), '')
  assert.match(await check(filtered(`(SELECT cella.sees('ledger')) OR l.member = cella.reader()`)), /ledger.lines is declared shared, but shows ledger.line.member/)
  assert.match(await check(filtered(`EXISTS (SELECT FROM ledger.line m WHERE m.account = l.account)`)), /ledger.lines is declared shared, but shows ledger.line.member/)
  assert.match(await check(filtered(`l.member = cella.reader() OR l.amount > 0`)), /ledger.lines is declared shared, but shows ledger.line.member/)
})

test('a keyed function matches its rows by its argument\'s digest', async () => {
  const keyed = (where, by = 'secret') => `${fn('found(secret bytea) RETURNS TABLE (member text)', `SELECT l.member FROM ledger.line l WHERE ${where}`)}
COMMENT ON FUNCTION ledger.found(bytea) IS 'audience: keyed by ${by}: for whoever holds the secret';`
  assert.equal(await check(keyed('l.digest = sha256(found.secret)')), '')
  assert.equal(await check(keyed('sha256(secret) = l.digest')), '')
  assert.match(await check(keyed('l.digest = found.secret OR true')), /ledger.found is declared keyed by secret, but compares no column of its rows with its digest/)
  // A digest compared with itself, an expression or another argument
  // matches no row by its own, and returns them all.
  for (const where of ['sha256(found.secret) = sha256(found.secret)', 'sha256(secret) = sha256(secret)', "sha256(found.secret) = '\\x00'::bytea", 'sha256(found.secret) = found.other', 'sha256(found.secret) = other']) {
    const two = `${fn('found(secret bytea, other bytea) RETURNS TABLE (member text)', `SELECT l.member FROM ledger.line l WHERE ${where}`)}
COMMENT ON FUNCTION ledger.found(bytea, bytea) IS 'audience: keyed by secret: for whoever holds the secret';`
    assert.match(await check(two), /ledger.found is declared keyed by secret, but compares no column of its rows with its digest/, where)
  }
  assert.match(await check(keyed('l.digest = sha256(found.secret)', 'key')), /ledger.found is declared keyed by key, which is not one argument it takes/)
})

test('a keyed function shows only the relations its digest keys, by itself or by an equality joining them', async () => {
  const keyed = (body) => `${fn('found(secret bytea) RETURNS TABLE (member text)', body)}
COMMENT ON FUNCTION ledger.found(bytea) IS 'audience: keyed by secret: for whoever holds the secret';`
  const loose = /ledger.found is declared keyed by secret, but shows l, which its digest does not key/
  // A second copy of the keyed table, joined to it by nothing, answers
  // every row it holds to whoever holds one secret.
  assert.match(await check(keyed('SELECT l.member FROM ledger.line l, ledger.line l2 WHERE l2.digest = sha256(found.secret)')), loose)
  assert.match(await check(keyed('SELECT l.member FROM ledger.line l CROSS JOIN ledger.line l2 WHERE l2.digest = sha256(found.secret)')), loose)
  assert.match(await check(keyed('SELECT l.member FROM ledger.line l JOIN ledger.line l2 ON true WHERE l2.digest = sha256(found.secret)')), loose)
  assert.match(await check(keyed('SELECT l.member FROM ledger.line l, ledger.line l2 WHERE l2.digest = sha256(found.secret) AND (l.member = l2.member OR true)')), loose)
  assert.match(await check(keyed('SELECT l.* FROM ledger.line l, ledger.line l2 WHERE l2.digest = sha256(found.secret)')), loose)
  assert.match(await check(keyed('SELECT * FROM ledger.line l, ledger.line l2 WHERE l2.digest = sha256(found.secret)')), loose)
  assert.match(
    await check(keyed('SELECT l2.member FROM ledger.line l2 WHERE l2.digest = sha256(found.secret) UNION ALL SELECT l.member FROM ledger.line l, ledger.line l2 WHERE l2.digest = sha256(found.secret)')),
    loose,
  )
  // Joined to the keyed one by an equality of their columns, in its
  // WHERE, its ON or its USING, directly or through another, it shows
  // only the rows the digest matches.
  for (const body of [
    'SELECT l2.member FROM ledger.line l, ledger.line l2 WHERE l.digest = sha256(found.secret) AND l2.member = l.member',
    'SELECT l2.member FROM ledger.line l JOIN ledger.line l2 ON l2.member = l.member AND l2.amount > 0 WHERE l.digest = sha256(found.secret)',
    'SELECT l2.member FROM ledger.line l JOIN ledger.line l2 USING (account) WHERE l.digest = sha256(found.secret)',
    'SELECT l3.member FROM ledger.line l JOIN ledger.line l2 ON l2.account = l.account JOIN ledger.line l3 ON l3.member = l2.member WHERE l.digest = sha256(found.secret)',
    'SELECT l.member FROM ledger.line l, ledger.line l2 WHERE l.digest = sha256(found.secret)',
    'SELECT l.member, (SELECT max(l2.amount) FROM ledger.line l2 WHERE l2.account = l.account) FROM ledger.line l WHERE l.digest = sha256(found.secret)',
  ]) {
    assert.equal(await check(keyed(body)), '', body)
  }
  // A scalar subquery it shows is read the same way: its relations tied
  // by its own WHERE to the keyed one, or every row they hold answers.
  for (const body of [
    'SELECT (SELECT string_agg(l.member, \',\') FROM ledger.line l) FROM ledger.line l2 WHERE l2.digest = sha256(found.secret)',
    'SELECT (SELECT max(l.member) FROM ledger.line l WHERE l.amount > 0) FROM ledger.line l2 WHERE l2.digest = sha256(found.secret)',
  ]) {
    assert.match(await check(keyed(body)), loose, body)
  }
  // A test narrows only its own rows: a scalar subquery's WHERE, or an
  // outer join's ON on its preserved side, keys nothing the arm returns.
  for (const body of [
    'SELECT l.member, (SELECT 1 FROM ledger.line l3 WHERE l3.digest = sha256(found.secret) AND l3.member = l.member) FROM ledger.line l, ledger.line l2 WHERE l2.digest = sha256(found.secret)',
    'SELECT l.member FROM ledger.line l LEFT JOIN ledger.line l3 ON l3.member = l.member AND l3.digest = sha256(found.secret), ledger.line l2 WHERE l2.digest = sha256(found.secret)',
    'SELECT l.member FROM ledger.line l2 CROSS JOIN ledger.line l LEFT JOIN ledger.line l3 ON l3.member = l.member AND l3.account = l2.account WHERE l2.digest = sha256(found.secret)',
    'SELECT l.member FROM ledger.line l2 FULL JOIN ledger.line l ON l.member = l2.member WHERE l2.digest = sha256(found.secret)',
  ]) {
    assert.match(await check(keyed(body)), loose, body)
  }
  for (const body of [
    'SELECT l.member, l3.amount FROM ledger.line l LEFT JOIN ledger.line l3 ON l3.member = l.member WHERE l.digest = sha256(found.secret)',
    'SELECT l.member, l3.amount FROM ledger.line l3 RIGHT JOIN ledger.line l ON l3.member = l.member WHERE l.digest = sha256(found.secret)',
  ]) {
    assert.equal(await check(keyed(body)), '', body)
  }
  // A query it reads as a relation, a subquery in its FROM, a WITH query
  // or a view, may mix its rows before the digest is compared, by a cross
  // join, a sum or a window inside it: only a table is keyed or shown.
  const view = 'CREATE VIEW ledger.both WITH (security_invoker = true) AS SELECT l.member, l2.digest FROM ledger.line l CROSS JOIN ledger.line l2;\n'
  for (const [body, before = ''] of [
    ['SELECT x.member FROM (SELECT l.member, l2.digest FROM ledger.line l CROSS JOIN ledger.line l2) x WHERE x.digest = sha256(found.secret)'],
    ['WITH x AS (SELECT l.member, l2.digest FROM ledger.line l CROSS JOIN ledger.line l2) SELECT x.member FROM x WHERE x.digest = sha256(found.secret)'],
    ['SELECT x.everyone FROM (SELECT l.digest, string_agg(l.member, \',\') OVER () AS everyone FROM ledger.line l) x WHERE x.digest = sha256(found.secret)'],
    ['SELECT x.member FROM ledger.both x WHERE x.digest = sha256(found.secret)', view],
    ['SELECT x.member FROM ledger.line l JOIN (SELECT l2.member FROM ledger.line l2) x ON x.member = l.member WHERE l.digest = sha256(found.secret)'],
  ]) {
    assert.match(await check(before + keyed(body)), /ledger.found is declared keyed by secret, but shows x, a query and not a table/, body)
  }
})

test('a shared function shows through its star, its WITH and the subqueries in its FROM', async () => {
  const shared = (body) => `${fn('lines() RETURNS SETOF ledger.line', body)}
COMMENT ON FUNCTION ledger.lines() IS 'audience: shared: every line';`
  for (const body of [
    'SELECT * FROM ledger.line',
    'SELECT l.* FROM ledger.line l',
    'WITH w AS (SELECT l.member AS who FROM ledger.line l) SELECT w.who FROM w',
    'WITH w AS (SELECT l.member FROM ledger.line l) SELECT * FROM w',
    'WITH w (who) AS (SELECT l.member FROM ledger.line l), v AS (SELECT who FROM w) SELECT v.who FROM v',
    'SELECT x.who FROM (SELECT l.member AS who FROM ledger.line l) x',
    'SELECT x.* FROM (SELECT l.member, sum(l.amount) FROM ledger.line l GROUP BY l.member) x',
  ]) {
    assert.match(await check(shared(body)), /ledger.lines is declared shared, but shows ledger.line.member, which says whose a row is/, body)
  }
  const sums = `${fn('totals() RETURNS TABLE (account text, total bigint)', 'WITH w AS (SELECT l.account, sum(l.amount)::bigint AS total FROM ledger.line l GROUP BY l.account) SELECT * FROM w')}
COMMENT ON FUNCTION ledger.totals() IS 'audience: shared by account: the coop''s totals by account';`
  assert.equal(await check(sums), '')
})

test('a declared function the check cannot read is refused', async () => {
  const pl = `CREATE FUNCTION ledger.lines() RETURNS TABLE (member text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$ BEGIN RETURN QUERY SELECT l.member FROM ledger.line l; END $$;
COMMENT ON FUNCTION ledger.lines() IS 'audience: shared: every member';`
  assert.match(await check(pl), /ledger.lines is declared shared, but returns no query the check reads: write it LANGUAGE sql/)
})

test('a declared function any login may call is refused, until it revokes PUBLIC and grants the app', async () => {
  const totals = `${fn('totals() RETURNS TABLE (account text, total bigint)', 'SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account')}
COMMENT ON FUNCTION ledger.totals() IS 'audience: shared by account: the coop''s totals by account';
`
  const revoke = 'REVOKE EXECUTE ON FUNCTION ledger.totals() FROM PUBLIC;\n'
  const grant = 'GRANT EXECUTE ON FUNCTION ledger.totals() TO cella_app, cella_guards;\n'
  const open = await check(totals, [executes])
  assert.match(open, /ledger.totals runs as its owner and declares its audience, yet any login may call it: REVOKE EXECUTE ON FUNCTION ledger.totals\(\) FROM PUBLIC/)
  assert.match(open, /ledger.totals runs as its owner and declares its audience, and the app may not call it: GRANT EXECUTE ON FUNCTION ledger.totals\(\) TO cella_app/)
  assert.doesNotMatch(await check(totals + grant, [executes]), /the app may not call it/)
  assert.match(await check(totals + grant, [executes]), /yet any login may call it/, 'a grant to the app leaves PUBLIC its EXECUTE')
  assert.match(await check(totals + revoke, [executes]), /the app may not call it/, 'a revoke alone leaves the app none')
  assert.match(await check(totals + revoke + 'GRANT EXECUTE ON FUNCTION ledger.totals() TO cella_guards;\n', [executes]), /the app may not call it/)
  assert.equal(await check(totals + revoke + grant, [executes]), '')
  assert.equal(await check(totals + grant + totals.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION') + revoke, [executes]), '', 'a grant before a replacement outlives it')
  assert.equal(await check(totals + revoke + 'REVOKE ALL ON FUNCTION ledger.totals() FROM PUBLIC;\nGRANT ALL ON FUNCTION ledger.totals() TO cella_app;\n', [executes]), '')
  assert.match(await check(totals + revoke + grant + 'GRANT EXECUTE ON FUNCTION ledger.totals() TO PUBLIC;\n', [executes]), /yet any login may call it/)
  assert.match(await check(totals + revoke + grant + 'REVOKE EXECUTE ON FUNCTION ledger.totals() FROM cella_app;\n', [executes]), /the app may not call it/)
  assert.match(await check(`${totals + revoke + grant}DROP FUNCTION ledger.totals();\n${totals}`, [executes]), /yet any login may call it/, 'a drop takes its privileges')
})

test('a declared function a guard calls, directly or through an invoker function or a view, is granted to cella_guards', async () => {
  const totals = `${fn('totals() RETURNS TABLE (account text, total bigint)', 'SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account')}
COMMENT ON FUNCTION ledger.totals() IS 'audience: shared by account: the coop''s totals by account';
REVOKE EXECUTE ON FUNCTION ledger.totals() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ledger.totals() TO cella_app;
`
  const guard = (body, security = 'SECURITY INVOKER') => `CREATE FUNCTION ledger.over(entry jsonb) RETURNS text LANGUAGE sql STABLE ${security} SET search_path = pg_catalog, pg_temp BEGIN ATOMIC ${body}; END;
INSERT INTO cella.guard (op, fn, owner) VALUES ('ledger:line:post', 'ledger.over(jsonb)', 'ledger');
`
  const direct = guard('SELECT CASE WHEN EXISTS (SELECT FROM ledger.totals() t WHERE t.total > 0) THEN NULL END')
  assert.match(await check(totals + direct, [executes]), /ledger.totals runs as its owner and declares its audience, and the guard ledger.over\(jsonb\) calls it as cella_guards, who may not: GRANT EXECUTE ON FUNCTION ledger.totals\(\) TO cella_guards/)
  assert.equal(await check(`${totals}GRANT EXECUTE ON FUNCTION ledger.totals() TO cella_guards;\n${direct}`, [executes]), '')
  const inner = `${fn('open() RETURNS boolean', 'SELECT EXISTS (SELECT FROM ledger.totals() t WHERE t.total > 0)', 'SECURITY INVOKER')}`
  assert.match(await check(totals + inner + guard('SELECT CASE WHEN ledger.open() THEN NULL END'), [executes]), /the guard ledger.over\(jsonb\) calls it as cella_guards/, 'through an invoker function')
  const view = 'CREATE VIEW ledger.positive AS SELECT t.account FROM ledger.totals() t WHERE t.total > 0;\n'
  assert.match(await check(totals + view + guard('SELECT CASE WHEN EXISTS (SELECT FROM ledger.positive) THEN NULL END'), [executes]), /the guard ledger.over\(jsonb\) calls it as cella_guards/, 'through a view, whose call is its caller\'s')
  assert.equal(await check(totals + direct.replace('SECURITY INVOKER', 'SECURITY DEFINER'), [executes]), '', 'a definer guard calls it as its owner')
  assert.equal(await check(totals + direct.replace(/INSERT INTO cella.guard.*\n/, ''), [executes]), '', 'a function no guard registers is no guard')
})

test('a drop naming no arguments takes the sole overload with arguments\' privileges, or is ambiguous', async () => {
  const withArg = `${fn('totals(since date) RETURNS TABLE (account text, total bigint)', 'SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account')}
COMMENT ON FUNCTION ledger.totals(date) IS 'audience: shared by account: the coop''s totals by account';
`
  const revoke = 'REVOKE EXECUTE ON FUNCTION ledger.totals(date) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals(date) TO cella_app;\n'
  assert.equal(await check(withArg + revoke, [executes]), '', 'totals(date) is revoked from PUBLIC and granted to the app')
  const recreated = await check(`${withArg + revoke}DROP FUNCTION ledger.totals;\n${withArg}`, [executes])
  assert.match(
    recreated,
    /ledger.totals runs as its owner and declares its audience, yet any login may call it/,
    'an argument-less drop takes totals(date)\'s privileges, its sole overload with arguments; Postgres resets the recreated function to PUBLIC, so it is open again',
  )
  const second = `${fn('totals(scalar int) RETURNS TABLE (account text, total bigint)', 'SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account')}
COMMENT ON FUNCTION ledger.totals(int) IS 'audience: shared by account: the coop''s totals by account';
`
  const ambiguous = await check(`${withArg + revoke}${second}DROP FUNCTION ledger.totals;\n`, [executes])
  assert.match(ambiguous, /drops ledger\.totals, naming no arguments: ledger\.totals is overloaded, which Postgres refuses as ambiguous/)
  assert.doesNotMatch(ambiguous, /ledger\.totals\(date\)/, 'the ambiguous drop reaches neither overload: totals(date) keeps its privileges')
})

test('a declared function made definer by ALTER is held too; an invoker or an undeclared one is not', async () => {
  const altered = `CREATE FUNCTION ledger.totals() RETURNS TABLE (account text, total bigint) LANGUAGE sql STABLE BEGIN ATOMIC SELECT l.account, sum(l.amount)::bigint FROM ledger.line l GROUP BY l.account; END;
ALTER FUNCTION ledger.totals() SECURITY DEFINER SET search_path = pg_catalog, pg_temp;
COMMENT ON FUNCTION ledger.totals() IS 'audience: shared by account: the coop''s totals by account';
`
  assert.match(await check(altered, [executes]), /ledger.totals runs as its owner and declares its audience, yet any login may call it/)
  const invoker = `${fn('lines() RETURNS TABLE (member text)', 'SELECT l.member FROM ledger.line l', 'SECURITY INVOKER')}
COMMENT ON FUNCTION ledger.lines() IS 'audience: shared: as its reader reads them';`
  assert.equal(await check(invoker, [executes]), '')
  assert.equal(await check(fn('holds(who text) RETURNS boolean', 'SELECT EXISTS (SELECT FROM ledger.line l WHERE l.member = who AND who = cella.reader())'), [executes]), '')
})

// A declared function made and commented by its signature alone, `sig`
// e.g. 'totals()' or 'totals(date)': what the revoke/grant rule checks,
// with none of definers' own demands on its body.
const audience = (sig, why = 'audience: shared: why') =>
  `${fn(`${sig} RETURNS boolean`, 'SELECT true')}COMMENT ON FUNCTION ledger.${sig} IS '${why}';\n`

test('an overload is held to its own signature: a revoke or a grant on one leaves another open', async () => {
  const both = audience('totals()') + audience('totals(date)')
  const fixedZero = 'REVOKE EXECUTE ON FUNCTION ledger.totals() FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals() TO cella_app;\n'
  const zero = await check(both + fixedZero, [executes])
  assert.equal(zero.split('\n').length, 2, 'only totals(date), not totals(), is still open')
  assert.match(zero, /ledger.totals runs as its owner and declares its audience, yet any login may call it: REVOKE EXECUTE ON FUNCTION ledger\.totals\(date\)/, 'totals(date) is still open though totals() is fixed, and is named by its own signature')
  const fixedOne = 'REVOKE EXECUTE ON FUNCTION ledger.totals(date) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals(date) TO cella_app;\n'
  assert.equal(await check(both + fixedZero + fixedOne, [executes]), '', 'each overload is now revoked and granted on its own')
})

test('an overload an array argument alone tells apart keeps its own signature too', async () => {
  const both = audience('totals(text)') + audience('totals(text[])')
  const fixedScalar = 'REVOKE EXECUTE ON FUNCTION ledger.totals(text) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals(text) TO cella_app;\n'
  const stillOpen = await check(both + fixedScalar, [executes])
  assert.match(
    stillOpen,
    /apps\/org\/feats\/ledger\/server\/drivers\/pg\/001\.sql: ledger\.totals runs as its owner and declares its audience, yet any login may call it/,
    'totals(text[]) is still open though totals(text) is fixed',
  )
  assert.match(stillOpen, /the app may not call it/, 'and the app, lacking its own grant, may not call totals(text[]) either')
  const fixedArray = 'REVOKE EXECUTE ON FUNCTION ledger.totals(text[]) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals(text[]) TO cella_app;\n'
  assert.equal(await check(both + fixedScalar + fixedArray, [executes]), '', 'each overload, text and text[], is now revoked and granted on its own')
  assert.equal(
    await check(audience('totals(text[3][])') + fixedArray, [executes]),
    '',
    'an array argument is one type whatever its bounds and dimensions, as Postgres takes it',
  )
})

test('a schema-wide revoke and grant cover a function made before it, never one made after', async () => {
  const before = audience('totals()')
  const wide = 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA ledger FROM PUBLIC;\nGRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA ledger TO cella_app;\n'
  assert.equal(await check(before + wide, [executes]), '', 'made before the schema-wide statements, totals is covered by them')
  const after = audience('counts()')
  const open = await check(before + wide + after, [executes])
  assert.equal(open.split('\n').length, 2, 'only counts, not totals, is still open')
  assert.doesNotMatch(open, /ledger\.totals/, 'totals is covered by the schema-wide statements, before counts is even made')
  assert.match(open, /ledger.counts runs as its owner and declares its audience, yet any login may call it/, 'made after them, counts is not')
  assert.equal(await check(before + wide + after + 'REVOKE EXECUTE ON ALL ROUTINES IN SCHEMA ledger FROM PUBLIC;\nGRANT EXECUTE ON ALL ROUTINES IN SCHEMA ledger TO cella_app;\n', [executes]), '', 'ALL ROUTINES IN SCHEMA, run again, now covers counts too')
})

// Every built-in alias Postgres resolves to the same type, an array
// named by its brackets or by the catalog's own name for it, and a
// quoted identifier's case, spell one overload: the CREATE and the
// REVOKE/GRANT that read it unalike still hold it to the same privileges.
test('a function\'s signature is read as Postgres resolves it, whatever its spelling', async () => {
  const schema = `${audience('opens(text[])')}REVOKE EXECUTE ON FUNCTION ledger.opens(pg_catalog.text[]) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.opens(pg_catalog.text[]) TO cella_app;\n`
  assert.equal(await check(schema, [executes]), '', 'pg_catalog.text[] is text[], the catalog\'s own schema')
  const internal = `${audience('opens(_text)')}REVOKE EXECUTE ON FUNCTION ledger.opens(text[]) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.opens(text[]) TO cella_app;\n`
  assert.equal(await check(internal, [executes]), '', '_text is the catalog\'s own name for the array of text')
  const aliased = `${audience('opens(int)')}REVOKE EXECUTE ON FUNCTION ledger.opens(int4) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.opens(int4) TO cella_app;\n`
  assert.equal(await check(aliased, [executes]), '', 'int, integer and int4 are one type, as bigint/int8, smallint/int2, boolean/bool, double precision/float8, real/float4, varchar/character varying and timestamptz/timestamp with time zone each are')
  const quoted = await check(`${audience('opens(text)')}${audience('opens("Text")')}REVOKE EXECUTE ON FUNCTION ledger.opens(text) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.opens(text) TO cella_app;\n`, [executes])
  assert.doesNotMatch(quoted, /ledger\.opens\(text\)/, 'opens(text) is fixed')
  assert.match(quoted, /REVOKE EXECUTE ON FUNCTION ledger\.opens\(Text\) FROM PUBLIC/, 'a quoted "Text" keeps its case, never folded as an unquoted one is, and is no text')
})

// REVOKE/GRANT … ON FUNCTION f, naming no arguments, names the sole
// function f whatever its arguments; Postgres itself refuses it where
// f is overloaded.
test('a revoke or a grant naming no arguments reaches the sole overload, or is ambiguous', async () => {
  const sole = `${audience('opens(text)')}REVOKE EXECUTE ON FUNCTION ledger.opens FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.opens TO cella_app;\n`
  assert.equal(await check(sole, [executes]), '', 'opens, naming no arguments, is opens(text), its one overload')
  const both = audience('opens(text)') + audience('opens(int)')
  const ambiguous = await check(`${both}REVOKE EXECUTE ON FUNCTION ledger.opens FROM PUBLIC;\n`, [executes])
  assert.match(ambiguous, /revokes on ledger\.opens, naming no arguments: ledger\.opens is overloaded, which Postgres refuses as ambiguous/)
  assert.match(ambiguous, /ledger\.opens\(text\)/, 'the ambiguous revoke reaches neither overload: both are still open')
  assert.match(ambiguous, /ledger\.opens\(int4\)/)
})

// DROP FUNCTION f, naming no arguments, is read the same way: it drops
// the sole overload of f whatever its arguments, and so takes its
// privileges, as a real drop does; Postgres itself refuses it, taking
// neither, where f is overloaded.
test('a DROP naming no arguments drops the sole overload, or is ambiguous, and takes its privileges', async () => {
  const opens = audience('opens(text)')
  const fixed = 'REVOKE EXECUTE ON FUNCTION ledger.opens(text) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.opens(text) TO cella_app;\n'
  assert.equal(await check(opens + fixed, [executes]), '', 'revoked from PUBLIC and granted to the app, opens(text) is compliant')
  const redone = await check(`${opens + fixed}DROP FUNCTION ledger.opens;\n${opens}`, [executes])
  assert.match(redone, /yet any login may call it/, 'DROP FUNCTION opens, naming no arguments, drops the sole overload opens(text) and takes its privileges, which a recreate does not restore')

  const both = audience('opens(text)') + audience('opens(int)')
  const ambiguous = await check(`${both}DROP FUNCTION ledger.opens;\n`, [executes])
  assert.match(ambiguous, /drops ledger\.opens, naming no arguments: ledger\.opens is overloaded, which Postgres refuses as ambiguous/)
  assert.match(ambiguous, /ledger\.opens\(text\)/, 'the ambiguous drop reaches neither overload: both are still open')
  assert.match(ambiguous, /ledger\.opens\(int4\)/)
})

test('REVOKE/GRANT on ROUTINE or PROCEDURE are read the same as on FUNCTION', async () => {
  const both = audience('totals()') + 'REVOKE EXECUTE ON ROUTINE ledger.totals() FROM PUBLIC;\nGRANT EXECUTE ON PROCEDURE ledger.totals() TO cella_app;\n'
  assert.equal(await check(both, [executes]), '')
  const partial = await check(audience('totals()') + 'REVOKE EXECUTE ON ROUTINE ledger.totals() FROM PUBLIC;\n', [executes])
  assert.doesNotMatch(partial, /yet any login may call it/, 'the ROUTINE revoke is read: PUBLIC no longer may call it')
  assert.match(partial, /the app may not call it/, 'but it was never granted to the app')
})

test('REVOKE GRANT OPTION FOR EXECUTE takes back no one\'s EXECUTE, its own', async () => {
  const untouched = audience('totals()') + 'REVOKE GRANT OPTION FOR EXECUTE ON FUNCTION ledger.totals() FROM PUBLIC;\n'
  assert.match(await check(untouched, [executes]), /yet any login may call it/, 'PUBLIC keeps EXECUTE: only its grant option was revoked, never granted')
  const compliant = audience('totals()') + 'REVOKE EXECUTE ON FUNCTION ledger.totals() FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals() TO cella_app;\nREVOKE GRANT OPTION FOR EXECUTE ON FUNCTION ledger.totals() FROM cella_app;\n'
  assert.equal(await check(compliant, [executes]), '', 'cella_app keeps EXECUTE: only its grant option on it was revoked')
})

test('a later GRANT … TO PUBLIC undoes an earlier revoke, named or schema-wide', async () => {
  const compliant = audience('totals()') + 'REVOKE EXECUTE ON FUNCTION ledger.totals() FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals() TO cella_app;\n'
  assert.equal(await check(compliant, [executes]), '')
  assert.match(await check(`${compliant}GRANT EXECUTE ON FUNCTION ledger.totals() TO PUBLIC;\n`, [executes]), /yet any login may call it/, 'a named re-grant to PUBLIC undoes it')
  assert.match(await check(`${compliant}GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA ledger TO PUBLIC;\n`, [executes]), /yet any login may call it/, 'a schema-wide re-grant to PUBLIC undoes it too')
})
