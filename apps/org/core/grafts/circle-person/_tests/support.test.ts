// The support mandate, against the notary itself, on a database holding
// only the app's core: granted, a named outside person holds the role's
// mandates in its circle, as a tenure of the role would, each clamped to
// that circle, one scoped over every circle or over another reaching no
// other circle's records by `may`, `covered` or `uncapped`, and no seat, no
// power of its circle's members and no other circle's; past its end, or once
// ended, nothing. A second grant in another circle or role is refused
// while the first holds, and the same terms renew it; two grants made at
// once for one person take turns, so the second reads the first and is
// refused. Terms in the assembly, for an agent, in a role there is not,
// in a role of another circle or past 30 days are refused, naming no
// person, and the table refuses an agent's row. The log its commands
// wrote, folded by their SQL and replayed by evolve, is the same row for
// row. That a motion carries each is membership-motion's, which this
// database does not hold, so nothing here cites one. Run by `cella test
// slice circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import type { Deps } from '@cella/org-db'
import { endSupport, grantSupport, supported } from '../server/api/index.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'support.example'
const ana = 'ana@support.example' // writes the grants, as a motion's closer would
const aide = 'aide@support.example' // at the support organisation
const helper = 'helper@support.example' // granted support by two motions at once
const scribe = 'scribe@support.example' // an agent

const as = (actor: string, on: pg.Client = db): Deps => ({ db: on, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const on = (day: string) => db.query(`SET cella.clock = '${day}'`)
const refusedAt = (c: { refused: { reason: string }[] }) => c.refused.map((r) => r.reason).join('; ')
const may = async (power: string, about: string, day: string) =>
  (await db.query<{ may: boolean }>('SELECT circle_person.may($1, $2, NULL, $3, $4) AS may', [aide, power, about, day])).rows[0].may
const covered = async (power: string, day: string) =>
  (await db.query<{ c: string[] }>('SELECT circle_person.covered($1, $2, $3) AS c', [aide, power, day])).rows[0].c
const uncapped = async (power: string, about: string, day: string) =>
  (await db.query<{ u: boolean }>('SELECT circle_person.uncapped($1, $2, $3, $4) AS u', [aide, power, about, day])).rows[0].u
const grant = (over: Partial<{ circle: string; person: string; role: string; until: string }> = {}) =>
  grantSupport([{ circle: 'web', person: aide, role: 'lead', organisation: 'Helpdesk', until: '2026-11-10', motion: 'm-test-1', ...over }], as(ana))

before(async () => {
  await db.connect()
  await on('2026-10-24')
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, kind, name) VALUES ($1, 'person', 'Ana'), ($2, 'person', 'Aide'), ($3, 'agent', 'Scribe')`, [ana, aide, scribe])
  for (const who of [ana, aide]) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('lead', '*', 'Circle lead') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('print-buyer', 'brand', 'Print buyer') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('tester', 'web', 'Tester') ON CONFLICT DO NOTHING`)
  // Web's lead manages its projects, by Web's own copy of the lead's
  // mandate; every seat in a circle proposes its motions, by a mandate on
  // the members of every circle.
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES (circle.circle_role('web', 'lead'), 'ag', 'manage-project', 'm-test/lead', 'own', '2025-01-01')`)
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('members:*', 'ag', 'propose', 'm-test/members', '2025-01-01')`)
  // Web's lead also edits every circle's tasks, and Brand's budgets, by
  // mandates scoped wider than its own circle: support reaches neither
  // past Web.
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES (circle.circle_role('web', 'lead'), 'ag', 'edit-task', 'm-test/lead-all', '2025-01-01')`)
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES (circle.circle_role('web', 'lead'), 'ag', 'edit-budget', 'm-test/lead-brand', 'brand', '2025-01-01')`)
})

after(async () => {
  await db.end()
})

test('granted, support holds the role\'s mandates in its circle, and no seat, no power of its circle\'s members and no other circle\'s', async () => {
  assert.equal(await may('manage-project', 'web', '2026-10-24'), false)
  const granted = await grant()
  assert.equal(refusedAt(granted), '')
  assert.equal(granted.applied.length, 1)
  assert.equal(await may('manage-project', 'web', '2026-10-24'), true)
  assert.deepEqual(await covered('manage-project', '2026-10-24'), ['web'])
  assert.equal(await may('manage-project', 'brand', '2026-10-24'), false)
  assert.equal(await may('propose', 'web', '2026-10-24'), false)
  const { rows } = await db.query(`SELECT FROM circle.seat WHERE member = $1`, [aide])
  assert.equal(rows.length, 0, 'support is no seat')
  // Its last day holds; the day it ends does not.
  assert.equal(await may('manage-project', 'web', '2026-11-09'), true)
  assert.equal(await may('manage-project', 'web', '2026-11-10'), false)
})

test('support clamps the role\'s mandates to its circle: one scoped over every circle or over another reaches no other circle\'s records', async () => {
  // Granted in the first test, until 10 November.
  assert.equal(await may('edit-task', 'web', '2026-10-24'), true, 'a mandate over every circle reaches the support\'s')
  assert.equal(await may('edit-task', 'brand', '2026-10-24'), false, 'and no other')
  assert.deepEqual(await covered('edit-task', '2026-10-24'), ['web'])
  assert.equal(await uncapped('edit-task', 'web', '2026-10-24'), true)
  assert.equal(await uncapped('edit-task', 'brand', '2026-10-24'), false)
  assert.equal(await may('edit-budget', 'brand', '2026-10-24'), false, 'a mandate over another circle reaches none of its records by support')
  assert.equal(await may('edit-budget', 'web', '2026-10-24'), false, 'nor the support\'s, which its scope does not cover')
  assert.deepEqual(await covered('edit-budget', '2026-10-24'), [])
  assert.equal(await uncapped('edit-budget', 'brand', '2026-10-24'), false)
})

test('ended, support holds nothing from the day it ends, and one that holds no more is not ended again', async () => {
  await on('2026-10-28')
  const ended = await endSupport([{ circle: 'web', person: aide, role: 'lead', motion: 'm-test-2' }], as(ana))
  assert.equal(refusedAt(ended), '')
  assert.equal(await may('manage-project', 'web', '2026-10-27'), true)
  assert.equal(await may('manage-project', 'web', '2026-10-28'), false)
  assert.match(refusedAt(await endSupport([{ circle: 'web', person: aide, role: 'lead', motion: 'm-test-3' }], as(ana))),
    /the person named holds no support mandate as lead in web on 2026-10-28/)
  // Granted again, it holds again, until its new end.
  await on('2026-10-29')
  assert.equal(refusedAt(await grant({ until: '2026-11-28' })), '')
  assert.equal(await may('manage-project', 'web', '2026-11-27'), true)
})

test('a second grant in another circle or role is refused while the first holds, naming no person, and the same terms renew it', async () => {
  // Granted again in the test before, as Web's lead until 28 November.
  await on('2026-10-29')
  for (const over of [{ circle: 'brand' }, { role: 'tester' }]) {
    const why = refusedAt(await grant({ ...over, until: '2026-11-20' }))
    assert.match(why, /a person holds one support mandate at a time, and the one named holds one as lead in web until 2026-11-28: a motion ending it, or its day passing, would allow this one/)
    assert.doesNotMatch(why, /aide@/, 'a refusal names no person')
  }
  assert.equal(await may('manage-project', 'brand', '2026-10-29'), false)
  const renewed = await grant({ until: '2026-11-27' })
  assert.equal(refusedAt(renewed), '')
  const { rows } = await db.query(`SELECT circle, role, to_char(until, 'YYYY-MM-DD') AS until FROM circle_person.support_mandate WHERE person = $1`, [aide])
  assert.deepEqual(rows, [{ circle: 'web', role: 'lead', until: '2026-11-27' }], 'one row, renewed')
})

test('terms the notary would refuse are refused, naming no person', async () => {
  await on('2026-10-30')
  const cases: [Partial<{ circle: string; person: string; role: string; until: string }>, RegExp][] = [
    [{ circle: 'ag' }, /support is never held in the assembly, whose seats are members' alone/],
    [{ person: scribe }, /the person named is an agent: support is held by people/],
    [{ person: 'nobody@support.example' }, /the person named is no one the coop knows/],
    [{ role: 'participant' }, /no role participant in web: name one of its roles/],
    [{ role: 'print-buyer' }, /no role print-buyer in web: name one of its roles/],
    [{ until: '2026-11-30' }, /support until 2026-11-30 holds past 2026-11-29, 30 days after 2026-10-30/],
    [{ until: '2026-10-30' }, /support until 2026-10-30 would end by 2026-10-30/],
    [{ until: 'next month' }, /support ends on a day, YYYY-MM-DD/],
  ]
  for (const [over, reason] of cases) {
    const why = refusedAt(await grant(over))
    assert.match(why, reason)
    assert.doesNotMatch(why, /aide@|scribe@|nobody@/, 'a refusal names no person')
  }
})

test('two grants at once for one person take turns: the second reads the first and is refused, and one row holds', async () => {
  await on('2026-10-30')
  await db.query(`INSERT INTO person.person (address, kind, name) VALUES ($1, 'person', 'Helper')`, [helper])
  const lock = `pg_advisory_xact_lock(hashtext('circle_person.support_mandate'), hashtext($1))`
  const hold = new pg.Client()
  const writers = [new pg.Client(), new pg.Client()]
  for (const c of [hold, ...writers]) {
    await c.connect()
    await c.query(`SET cella.clock = '2026-10-30'`)
    await c.query(`SET cella.scope = '${scope}'`)
  }
  try {
    // The person's lock held, both grants wait on it in their loads, each
    // having read nothing yet; let go, they run one after the other.
    await hold.query('BEGIN')
    await hold.query(`SELECT ${lock}`, [helper])
    const terms = [{ circle: 'web', role: 'lead' }, { circle: 'brand', role: 'print-buyer' }]
    const both = Promise.all(writers.map((c, i) =>
      grantSupport([{ ...terms[i], person: helper, organisation: 'Helpdesk', until: '2026-11-20', motion: `m-test-${10 + i}` }], as(ana, c))))
    let waiting = 0
    for (let tries = 0; waiting < 2 && tries < 250; tries++, await new Promise((r) => setTimeout(r, 20))) {
      waiting = Number((await db.query<{ n: string }>(
        `SELECT count(*) AS n FROM pg_locks l WHERE l.locktype = 'advisory' AND NOT l.granted
           AND l.classid = hashtext('circle_person.support_mandate')::oid AND l.objid = hashtext($1)::oid`, [helper])).rows[0].n)
    }
    await hold.query('COMMIT')
    const called = await both
    assert.equal(waiting, 2, 'both grants wait on the person\'s lock')
    assert.equal(called.reduce((n, c) => n + c.applied.length, 0), 1, 'one grant applies')
    const won = called.findIndex((c) => c.applied.length === 1)
    const first = terms[won]
    assert.match(refusedAt(called[1 - won]),
      new RegExp(`a person holds one support mandate at a time, and the one named holds one as ${first.role} in ${first.circle} until 2026-11-20`))
    const { rows } = await db.query(`SELECT circle, role FROM circle_person.support_mandate WHERE person = $1`, [helper])
    assert.deepEqual(rows, [first], 'the first stands, not written over')
    const logged = await db.query(`SELECT FROM cella.log WHERE op = 'circle-person:support:grant' AND form ->> 'person' = $1`, [helper])
    assert.equal(logged.rows.length, 1, 'the log holds the one grant')
  } finally {
    for (const c of [hold, ...writers]) {
      await c.end()
    }
  }
})

test('the table refuses an agent\'s row', async () => {
  await assert.rejects(
    db.query(`INSERT INTO circle_person.support_mandate (circle, person, role, organisation, granted, until) VALUES ('web', $1, 'lead', 'Helpdesk', '2026-10-24', '2026-11-01')`, [scribe]),
    /a support mandate is held by a person/,
  )
})

test('the log its commands wrote folds and replays to the same support mandates', async () => {
  const { rows } = await db.query<{ n: string; op: string; actor: string; date: string; payload: Record<string, unknown> }>(
    `SELECT n, op, actor, to_char(date, 'YYYY-MM-DD') AS date, form AS payload FROM cella.log WHERE op LIKE 'circle-person:support:%' ORDER BY n`,
  )
  assert.ok(rows.length >= 3)
  const log: Entry[] = rows.map((r) => ({ n: Number(r.n), op: r.op, actor: r.actor, date: r.date, payload: r.payload, v: versions }))
  assert.deepEqual(await supported(db, replay(log).supports, [aide, helper]), [])
})
