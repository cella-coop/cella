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
    const dir = join(repo, 'apps/org/feats/ledger/core/sql')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(repo, 'apps/org/feats/ledger/feat.toml'), 'name = "ledger"\n')
    writeFileSync(join(repo, 'apps/org/feat.toml'), 'name = "org"\n')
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
  assert.match(open, /ledger.totals runs as its owner and declares its audience, yet any login may call it: REVOKE EXECUTE ON FUNCTION ledger.totals\(…\) FROM PUBLIC/)
  assert.match(open, /ledger.totals runs as its owner and declares its audience, and the app may not call it: GRANT EXECUTE ON FUNCTION ledger.totals\(…\) TO cella_app/)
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
  assert.match(await check(both + fixedZero, [executes]), /ledger.totals runs as its owner and declares its audience, yet any login may call it/, 'totals(date) is still open though totals() is fixed')
  const fixedOne = 'REVOKE EXECUTE ON FUNCTION ledger.totals(date) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals(date) TO cella_app;\n'
  assert.equal(await check(both + fixedZero + fixedOne, [executes]), '', 'each overload is now revoked and granted on its own')
})

test('an overload an array argument alone tells apart keeps its own signature too', async () => {
  const both = audience('totals(text)') + audience('totals(text[])')
  const fixedScalar = 'REVOKE EXECUTE ON FUNCTION ledger.totals(text) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION ledger.totals(text) TO cella_app;\n'
  assert.match(
    await check(both + fixedScalar, [executes]),
    /apps\/org\/feats\/ledger\/core\/sql\/001\.sql: ledger\.totals runs as its owner and declares its audience, yet any login may call it/,
    'totals(text[]) is still open though totals(text) is fixed',
  )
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
  assert.match(await check(before + wide + after, [executes]), /ledger.counts runs as its owner and declares its audience, yet any login may call it/, 'made after them, counts is not')
  assert.equal(await check(before + wide + after + 'REVOKE EXECUTE ON ALL ROUTINES IN SCHEMA ledger FROM PUBLIC;\nGRANT EXECUTE ON ALL ROUTINES IN SCHEMA ledger TO cella_app;\n', [executes]), '', 'ALL ROUTINES IN SCHEMA, run again, now covers counts too')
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
