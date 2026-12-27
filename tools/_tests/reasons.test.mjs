// The reasons check: a reason the log keeps names no person
// (architecture/guards.md, "Guards"). A sentence built by `||` from prose that
// shows a person-bearing column, payload field or `cella.actor()` is
// refused; one that reads them only to decide, or shows circles, roles,
// amounts and dates, passes, as does SQL built by `||`. A TypeScript
// refusal is read alike, and a Rust one of every crate of the tree.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { sqlReasons, tsReasons, rustReasons, rsFiles, personal } from '../reasons.mjs'

const lib = await import('libpg-query')
await lib.loadModule?.()

const guard = (body) => `CREATE FUNCTION ledger.pays(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
${body}
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'circle' AS circle) p
  LEFT JOIN ledger.line l ON l.member = p.member;
END;
`
const check = (body) => sqlReasons(lib.parseSync, 'ledger.sql', guard(body))

test('a reason showing a member, the actor or a payload field naming one is refused', () => {
  const [member] = check(`    WHEN l.member IS NULL THEN p.member || ' has no line'`)
  assert.match(member, /^ledger\.sql:5: ledger\.pays builds a reason that shows p\.member, a person/)
  assert.match(check(`    WHEN true THEN coalesce(cella.actor(), 'no one') || ' may not pay'`)[0], /shows cella\.actor\(\)/)
  assert.match(check(`    WHEN true THEN 'the line is not ' || (payload ->> 'member') || '''s'`)[0], /shows ->> 'member'/)
  assert.match(check(`    WHEN true THEN 'no line ' || CASE WHEN l.circle IS NULL THEN p.member ELSE l.circle END`)[0], /shows p\.member/)
  assert.match(check(`    WHEN true THEN 'the line of ' || (SELECT min(x.holder) FROM ledger.line x) || ' is open'`)[0], /shows x\.holder/)
  assert.match(check(`    WHEN true THEN 'member ' || nullif(p.member, '')`)[0], /shows p\.member/)
  assert.match(check(`    WHEN true THEN 'member ' || greatest(p.member, l.member)`)[0], /shows p\.member/)
  assert.match(check(`    WHEN true THEN 'member ' || (l.owner).member`)[0], /shows \.member/)
  assert.match(check(`    WHEN true THEN 'the member is ' || p.members[1]`)[0], /shows p\.members/)
  assert.match(check(`    WHEN true THEN 'the line is ' || (l.lines)[p.member]`)[0], /shows p\.member/)
  assert.match(check(`    WHEN true THEN 'member ' || lower(payload ->> 'member')`)[0], /shows ->> 'member'/)
})

test('a reason that reads a person only to decide, or shows what is not one, passes', () => {
  assert.deepEqual(check(`    WHEN l.member IS DISTINCT FROM cella.actor() THEN 'the actor may pay only their own line, in ' || p.circle`), [])
  assert.deepEqual(check(`    WHEN true THEN 'the member''s lines are in ' || (SELECT string_agg(x.circle, ', ') FROM ledger.line x WHERE x.member = p.member)`), [])
  assert.deepEqual(check(`    WHEN true THEN 'the member holds no seat in ' || circle.arranger(p.member, cella.verdict_date())`), [])
  assert.deepEqual(check(`    WHEN true THEN 'the line is ' || l.amount::text || ' cents'`), [])
})

test('SQL built by || is no reason', () => {
  assert.deepEqual(check(`    WHEN true THEN 'SELECT x.' || p.member || ' FROM ledger.line x'`), [])
})

test('a TypeScript refusal showing a person is refused; one showing a record, not', () => {
  assert.match(tsReasons('attach.ts', 'throw refusal(`no worker ${input.worker}`)')[0], /^attach\.ts:1: a refusal shows \$\{input\.worker\}, a person/)
  assert.match(tsReasons('attach.ts', 'throw refusal(`no worker ${input.worker.toLowerCase()}`)')[0], /a refusal shows/)
  assert.deepEqual(tsReasons('attach.ts', 'throw refusal(`no expense ${input.expense}`)'), [])
})

test('a Rust refusal showing a subject or an actor is refused; one naming the role, or a device by hex, not', () => {
  const refusal = (body) => `fn x() {\n${body}\n}`
  assert.match(
    rustReasons('vault.rs', refusal(`    refuse(format!("{}'s {class} data was erased {when}: erasure wins", p.subject), "d");`))[0],
    /^vault\.rs:2: a refusal's reason shows subject, a person/,
  )
  assert.match(
    rustReasons('notary.rs', refusal(`    refuse(format!("{} by {} was never submitted: x", open.op, open.actor), "d");`))[0],
    /shows actor, a person/,
  )
  assert.match(
    rustReasons('notary.rs', refusal(`    refuse(format!("{op} by {actor} from device {}", &hex(&s.device)[..16]), at_ingress());`))[0],
    /shows actor, a person/,
  )
  assert.deepEqual(
    rustReasons('notary.rs', refusal(`    refuse(format!("{op} by its actor from device {}", &hex(&s.device)[..16]), at_ingress());`)),
    [],
  )
  assert.deepEqual(
    rustReasons('vault.rs', refusal(`    refuse(format!("no retention class {unknown}"), "d");`)),
    [],
  )
  // A reason built from a variable, or an already-made `&cella_guards::Error`,
  // is read through its own `#[error(...)]`, not here.
  assert.deepEqual(rustReasons('surface.rs', refusal('    refuse(&e);')), [])
})

test('a Rust Error variant\'s #[error] showing a member or a signer is refused; one naming the role, not', () => {
  assert.match(
    rustReasons('lib.rs', '#[error("{member} has two stances at receipt {receipt}")]\nConflict { receipt: i64 },')[0],
    /^lib\.rs:1: an Error variant's #\[error\] shows member, a person/,
  )
  assert.deepEqual(
    rustReasons('lib.rs', '#[error("a member has two stances at receipt {receipt}")]\nConflict { receipt: i64 },'),
    [],
  )
})

test('a Rust test module is skipped, and a refusal after it is still read at its own line', () => {
  const tests = '#[cfg(test)]\nmod tests {\n    fn t() { refuse(format!("{actor}"), "d"); }\n}\n'
  const after = 'fn y() {\n    refuse(format!("{} was never submitted", open.actor), "d");\n}\n'
  const found = rustReasons('notary.rs', tests + after)
  assert.equal(found.length, 1)
  assert.match(found[0], /^notary\.rs:6: a refusal's reason shows actor, a person/)
  assert.deepEqual(rustReasons('notary.rs', tests), [])
})

test('a RAISE showing a person is refused; one showing a record or a status, or a notary fault, not', () => {
  const trigger = (raise) => `CREATE FUNCTION ledger.moves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  ${raise}
  RETURN NEW;
END $$;
`
  const raises = (raise) => sqlReasons(lib.parseSync, 'ledger.sql', trigger(raise))
  assert.match(raises(`RAISE EXCEPTION '% is %, and cannot become %', OLD.member, OLD.status, NEW.status USING ERRCODE = 'triggered_action_exception';`)[0], /^ledger\.sql:3: a RAISE shows old\.member, a person/)
  assert.match(raises(`RAISE EXCEPTION '%', lower(OLD.member);`)[0], /a RAISE shows old\.member/)
  assert.match(raises(`RAISE EXCEPTION '%', payload ->> 'member';`)[0], /a RAISE shows ->> 'member'/)
  assert.match(raises(`RAISE EXCEPTION '% of %', NEW.id, coalesce(cella.actor(), 'none') USING ERRCODE = 'triggered_action_exception';`)[0], /a RAISE shows cella\.actor\(\)/)
  assert.deepEqual(raises(`RAISE EXCEPTION 'the member is %, and cannot become %', OLD.status, NEW.status;`), [])
  assert.deepEqual(raises(`RAISE EXCEPTION 'cella: % keeps the % of %', n, field, subject;`), [])
})

test('every crate of the tree is read, the cli and the analytics shell as a library; a target, a crate\'s tests and a src with no Cargo.toml beside it are not', async () => {
  const at = mkdtempSync(join(tmpdir(), 'reasons-'))
  const put = (path, text) => {
    mkdirSync(dirname(join(at, path)), { recursive: true })
    writeFileSync(join(at, path), text)
  }
  try {
    const refusal = 'fn x() {\n    refuse(format!("{} may not run it", open.actor), "d");\n}\n'
    put('apps/org/core/libs/guards/rs/Cargo.toml', '')
    put('apps/org/core/libs/guards/rs/src/lib.rs', refusal)
    put('apps/org/core/shells/cli/Cargo.toml', '')
    put('apps/org/core/shells/cli/src/call.rs', refusal)
    put('apps/org/core/shells/cli/src/nested/proof.rs', refusal)
    put('apps/org/core/shells/cli/tests/help.rs', refusal)
    put('apps/org/core/shells/cli/target/debug/build/out.rs', refusal)
    put('apps/org/core/shells/analytics/Cargo.toml', '')
    put('apps/org/core/shells/analytics/src/main.rs', '#[error("{member} may not read it")]\nDenied,\n')
    put('apps/org/core/shells/web/src/stray.rs', refusal)
    assert.deepEqual(rsFiles(at, 'apps/org').sort(), [
      'apps/org/core/libs/guards/rs/src/lib.rs',
      'apps/org/core/shells/analytics/src/main.rs',
      'apps/org/core/shells/cli/src/call.rs',
      'apps/org/core/shells/cli/src/nested/proof.rs',
    ])
    const found = await personal(at)
    assert.equal(found.length, 4)
    assert.ok(found.some((f) => /^apps\/org\/core\/shells\/cli\/src\/call\.rs:2: a refusal's reason shows actor/.test(f)))
    assert.ok(found.some((f) => /^apps\/org\/core\/shells\/analytics\/src\/main\.rs:1: an Error variant's #\[error\] shows member/.test(f)))
  } finally {
    rmSync(at, { recursive: true, force: true })
  }
})
