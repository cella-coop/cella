// The agent's mandate, against the notary itself, on a database holding
// the app's core: whoever answers for an agent's operator grants it, for
// 1 to 7 whole days, over a circle's records or the whole org's; the
// agent renews it by its own key before its end, no person signing; and
// whoever answers for its operator revokes it, the agent's next write
// refused. An agent holding none in force writes nothing, its renewal
// among them: one past its end is renewed by no one, only granted again.
// A grant or a revocation by someone who does not answer for the
// operator is refused, naming no person, and a scoped mandate refuses a
// power over another circle's records. Whoever answers for the operator
// enrols the agent's device, the key `cella mcp` names, and the agent
// signs by it; no one else does, the agent itself neither, and a key
// enrolled already or one no agent's is refused. Whoever answers for the
// operator revokes it too, and the next write it signs is refused. Each refusal says what
// would fix it. The log the commands wrote, folded by their SQL and replayed by
// evolve, is the same row for row. Run by `cella test slice
// circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import { write, type Deps } from '@cella/org-db'
import { enrolDevice, grantMandate, renewMandate, revokeMandate, unenrolDevice, against } from '../server/api/index.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'mandate.example'
const ana = 'ana@mandate.example' // operates the scribe
const lea = 'lea@mandate.example' // holds the keeper role, which operates the clerk
const scribe = 'scribe@mandate.example'
const clerk = 'clerk@mandate.example'

const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')), operator: operators[actor] })
const operators: Record<string, string> = { [scribe]: `person:${ana}`, [clerk]: 'role:mandate-keeper' }
const on = (day: string) => db.query(`SET cella.clock = '${day}'`)

// The agent's own write, its profile's name, which a mandate granted to
// `person` lets it make, so its agent's mandate alone decides it.
const named = (who: string, name: string) =>
  write(as(who), {
    op: 'person:person:profile' as const,
    request: { person: who, name },
    state: async (tx) => {
      await tx.query('UPDATE person.person SET name = $2 WHERE address = $1', [who, name])
      return null
    },
    payload: () => ({ person: who, fields: ['name'] }),
  })

// The agent's profile written by the device `cella mcp` would name.
const byKey = async (name: string) =>
  write({ db, actor: scribe, sign: signer(scope, scribe, fixture(scribe, 'mcp')), operator: operators[scribe] }, {
    op: 'person:person:profile' as const,
    request: { person: scribe, name },
    state: async (tx) => {
      await tx.query('UPDATE person.person SET name = $2 WHERE address = $1', [scribe, name])
      return null
    },
    payload: () => ({ person: scribe, fields: ['name'] }),
  })

const reason = (d: { state: string; reason?: string }) => (d.state === 'refused' ? d.reason ?? '' : '')
const refusedAt = (c: { refused: { reason: string }[]; entry: number | null }) => c.refused.map((r) => r.reason).join('; ')
const row = async (agent: string) =>
  (await db.query(`SELECT scope, term, to_char(until, 'YYYY-MM-DD') AS until, to_char(revoked, 'YYYY-MM-DD') AS revoked FROM circle_person.agent_mandate WHERE agent = $1`, [agent])).rows[0]

before(async () => {
  await db.connect()
  await on('2026-10-24')
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, kind, name) VALUES ($1, 'person', 'Ana'), ($2, 'person', 'Léa'), ($3, 'agent', 'Scribe'), ($4, 'agent', 'Clerk')`, [ana, lea, scribe, clerk])
  for (const who of [ana, lea, scribe, clerk]) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  for (const id of ['web', 'brand']) {
    await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $1) ON CONFLICT DO NOTHING', [id])
  }
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('mandate-keeper', $1, 'Keeper'), ('mandate-kept', $1, 'Kept')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'mandate-keeper'), ($1, $3, 'mandate-kept'), ($1, $4, 'mandate-kept')`, [root, lea, scribe, clerk])
  // Every person keeps their profile and their agents by a mandate
  // granted to `person`, which a mandate gives neither agent directly
  // (`holds` excludes them): each also holds a seat of its own, `mandate-kept`, and its
  // operating role, `mandate-keeper`, holds the same, so `unoperated`'s
  // checks of the agent's own seat and of its operator both pass.
  for (const power of ['keep-profile', 'keep-agents']) {
    await db.query(
      `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES
         ('person', $1, $2, $3, '2025-01-01'),
         ('mandate-kept', $1, $2, $4, '2025-01-01'),
         ('mandate-keeper', $1, $2, $5, '2025-01-01')`,
      [root, power, `m-test/${power}`, `m-test/${power}-kept`, `m-test/${power}-keeper`],
    )
  }
  await db.query(`INSERT INTO circle_person.operator (agent, person) VALUES ($1, $2)`, [scribe, ana])
  await db.query(`INSERT INTO circle_person.operator (agent, grantee) VALUES ($1, 'mandate-keeper')`, [clerk])
})

after(async () => {
  await db.end()
})

test('an agent holding no mandate writes nothing, and its operator\'s grant lets it', async () => {
  assert.match(reason(await named(scribe, 'Scribe')), /person:person:profile is an agent's write, and the agent holds no agent's mandate in force: its operator granting it one would allow it/)
  const granted = await grantMandate([{ agent: scribe }], as(ana))
  assert.equal(refusedAt(granted), '')
  assert.deepEqual(await row(scribe), { scope: null, term: 1, until: '2026-10-26', revoked: null }, 'a term of one day holds today and tomorrow')
  assert.equal(reason(await named(scribe, 'Scribe')), '')
})

test('a grant or revocation by someone who does not answer for the operator is refused, naming no person', async () => {
  const lea_ = await grantMandate([{ agent: scribe, term: 3 }], as(lea))
  assert.match(refusedAt(lea_), /the actor does not answer for the agent's operator: the person operating it keeps its mandate/)
  for (const who of [ana, lea, scribe]) {
    assert.ok(!refusedAt(lea_).includes(who), `the grant's refusal names no person: ${who}`)
  }
  const revoked = refusedAt(await revokeMandate([{ agent: scribe }], as(lea)))
  assert.match(revoked, /the actor does not answer for the agent's operator: the person operating it keeps its mandate/)
  for (const who of [ana, lea, scribe]) {
    assert.ok(!revoked.includes(who), `the revocation's refusal names no person: ${who}`)
  }
  assert.match(refusedAt(await grantMandate([{ agent: clerk }], as(ana))), /does not answer for the agent's operator: a holder of mandate-keeper keeps its mandate/)
  assert.equal(refusedAt(await grantMandate([{ agent: clerk, term: '2' }], as(lea))), '', 'a holder of the operating role answers for it')
  assert.match(refusedAt(await grantMandate([{ agent: clerk, term: 9 }], as(lea))), /an agent's mandate holds 1 to 7 whole days/)
  assert.match(refusedAt(await grantMandate([{ agent: clerk }], as(scribe))), /does not answer for the agent's operator/, 'an agent answers for no other')
})

test('the agent renews its own mandate by its own key before its end; past it, it writes nothing and renews nothing', async () => {
  await on('2026-10-25')
  assert.match(refusedAt(await renewMandate([{ agent: scribe }], as(ana))), /an agent renews its own mandate alone/)
  assert.equal(refusedAt(await renewMandate([{ agent: scribe }], as(scribe))), '')
  assert.equal((await row(scribe)).until, '2026-10-27', 'renewed, it holds through the next day')
  const renewal = (await db.query(`SELECT l.actor, encode(r.device, 'hex') AS device FROM cella.log l JOIN cella.receipt r ON r.n = l.receipt WHERE l.op = 'circle-person:mandate:renew' ORDER BY l.n DESC LIMIT 1`)).rows[0]
  assert.deepEqual([renewal.actor, renewal.device], [scribe, (await fixture(scribe, 'laptop')).key], 'the agent made it by its own key, no person')
  await on('2026-10-27')
  assert.match(reason(await named(scribe, 'Late')), /the agent holds no agent's mandate in force: it ended on 2026-10-27, unrenewed, and its operator granting it again would allow it/)
  assert.match(refusedAt(await renewMandate([{ agent: scribe }], as(scribe))), /holds no agent's mandate in force/)
  await db.query('BEGIN')
  await assert.rejects(
    db.query(`UPDATE circle_person.agent_mandate SET renewed = '2026-10-27', until = '2026-10-29' WHERE agent = $1`, [scribe]),
    /a mandate past its end or revoked is renewed by no one: its operator grants it again/,
  )
  await db.query('ROLLBACK')
})

test('a revoked mandate refuses the agent\'s next write, until its operator grants it again', async () => {
  assert.equal(refusedAt(await grantMandate([{ agent: scribe, term: 2 }], as(ana))), '')
  assert.equal(reason(await named(scribe, 'Again')), '')
  assert.equal(refusedAt(await revokeMandate([{ agent: scribe }], as(ana))), '')
  assert.match(reason(await named(scribe, 'Revoked')), /the agent holds no agent's mandate in force: its operator revoked it on 2026-10-27/)
  assert.match(refusedAt(await renewMandate([{ agent: scribe }], as(scribe))), /holds no agent's mandate in force/)
})

test('a scoped mandate refuses a power over another circle\'s records, even the agent\'s own profile, now a mandate judged by the same scope', async () => {
  assert.equal(refusedAt(await grantMandate([{ agent: scribe, scope: 'web' }], as(ana))), '')
  const acting = async (about: string) =>
    (await db.query<{ r: string | null }>(`SELECT circle_person.unoperated($1, 'mandate-test', NULL, $2, '2026-10-27') AS r`, [scribe, about])).rows[0].r
  assert.match((await acting('brand'))!, /the actor is an agent whose mandate covers web's records alone, and the write concerns brand's: its operator granting it a mandate over brand, or the whole org, would allow it/)
  assert.doesNotMatch((await acting('web')) ?? '', /covers web's records alone/)
  // Unlike a right, which bypassed the agent's mandate's scope entirely,
  // keep-profile is a mandate like any other now: scribe's own profile
  // is ag's record, which a mandate scoped to web alone does not cover.
  assert.match(reason(await named(scribe, 'Scoped')), /the actor is an agent whose mandate covers web's records alone, and the write concerns ag's/)
  // Restore an unscoped mandate for the tests that follow.
  assert.equal(refusedAt(await grantMandate([{ agent: scribe }], as(ana))), '')
  assert.equal(reason(await named(scribe, 'Unscoped again')), '')
})

test('whoever answers for the operator enrols the agent’s device, and the agent signs by it; no one else does', async () => {
  const mcp = (await fixture(scribe, 'mcp')).key
  assert.match(refusedAt(await enrolDevice([{ agent: scribe, key: mcp, alg: 'ed25519' }], as(lea))), /the actor does not answer for the agent's operator: the person operating it keeps its mandate/)
  assert.match(refusedAt(await enrolDevice([{ agent: scribe, key: mcp, alg: 'ed25519' }], as(scribe))), /does not answer for the agent's operator/, 'an agent enrols no key of its own, so a taken key enrols no other')
  assert.match(refusedAt(await enrolDevice([{ agent: ana, key: mcp, alg: 'ed25519' }], as(ana))), /the write names no agent/)
  assert.match(refusedAt(await enrolDevice([{ agent: scribe, key: 'c0ffee', alg: 'ed25519' }], as(ana))), /an Ed25519 device key is 32 bytes, in hex/)
  const enrolled = await enrolDevice([{ agent: scribe, key: mcp.toUpperCase(), alg: 'ed25519', label: 'cella mcp on the laptop' }], as(ana))
  assert.equal(refusedAt(enrolled), '')
  const device = (await db.query(`SELECT address, to_char(enrolled, 'YYYY-MM-DD') AS enrolled, enrolled_by FROM person.device WHERE key = decode($1, 'hex')`, [mcp])).rows[0]
  assert.deepEqual([device.address, device.enrolled, device.enrolled_by], [scribe, '2026-10-27', null], 'under the agent\'s address, today, by no device of its own')
  const entry = (await db.query(`SELECT actor, form FROM cella.log WHERE op = 'circle-person:device:enrol' ORDER BY n DESC LIMIT 1`)).rows[0]
  assert.deepEqual([entry.actor, entry.form.agent, entry.form.key], [ana, scribe, mcp], 'its entry names its operator, the agent and the key')
  assert.ok(typeof entry.form.label?.$commit === 'string' && !JSON.stringify(entry.form).includes('laptop'), 'and keeps its label as a commitment, never in the clear')
  assert.match(refusedAt(await enrolDevice([{ agent: clerk, key: mcp, alg: 'ed25519' }], as(lea))), /this device key is enrolled already/)
  assert.equal(reason(await byKey('Scribe by its key')), '', 'the agent signs by the device its operator enrolled')
})

test('whoever answers for the operator revokes the agent’s device, and the next write it signs is refused', async () => {
  const mcp = (await fixture(scribe, 'mcp')).key
  assert.match(refusedAt(await unenrolDevice([{ agent: scribe, key: mcp }], as(lea))), /the actor does not answer for the agent's operator/)
  assert.match(refusedAt(await unenrolDevice([{ agent: scribe, key: mcp }], as(scribe))), /does not answer for the agent's operator/, 'an agent revokes no key of its own')
  assert.match(refusedAt(await unenrolDevice([{ agent: clerk, key: mcp }], as(lea))), /no device [0-9a-f]+ is enrolled for the address named/, 'a key of another agent\'s is not this one\'s to revoke')
  assert.equal(refusedAt(await unenrolDevice([{ agent: scribe, key: mcp }], as(ana))), '')
  assert.match(reason(await byKey('Scribe, revoked')), /device [0-9a-f]+ was revoked on 2026-10-27: sign with a current device/)
  assert.match(refusedAt(await unenrolDevice([{ agent: scribe, key: mcp }], as(ana))), /was revoked on 2026-10-27 already/)
})

test('the log its commands wrote folds and replays to the same mandates, row for row', async () => {
  const { rows } = await db.query<{ n: string; op: string; actor: string; date: string; payload: Record<string, unknown> }>(
    `SELECT n, op, actor, to_char(date, 'YYYY-MM-DD') AS date, form AS payload FROM cella.log WHERE op LIKE 'circle-person:mandate:%' ORDER BY n`,
  )
  assert.ok(rows.length >= 6)
  const log: Entry[] = rows.map((r) => ({ n: Number(r.n), op: r.op, actor: r.actor, date: r.date, payload: r.payload, v: versions }))
  assert.deepEqual(await against(db, replay(log).agents, [scribe, clerk]), [])
})
