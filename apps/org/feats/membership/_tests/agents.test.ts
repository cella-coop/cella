// Agents and their operators, on a database holding the app's core, its
// circles, and the person and membership feats: an agent is a person of
// kind `agent`, and only an agent has an operator, a person of kind
// `person`, a role or a circle; `circle_person.acting` lets an agent a
// power by a mandate only where its operator gives it, a mandate to
// `person` passing through an operator who is a person themselves, never
// the agent's own; `circle_person.unnamed` refuses an agent's entry
// naming no operator, or another than its own. Run by `cella test slice
// membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const hugo = 'hugo@agents'
const camille = 'camille@agents'
// Each agent sits as the brand circle's lead, its mandate on its own
// circle issued by the assembly, but the courier, who sits as finance.
const scribe = 'scribe@agents' // operated by Camille, the manager
const courier = 'courier@agents' // operated by Hugo, brand's lead alone
const clerk = 'clerk@agents' // operated by the finance role, over web alone
const keeper = 'keeper@agents' // operated by the assembly, which issued its mandate
const stray = 'stray@agents' // operated by brand, which issued none
const orphan = 'orphan@agents' // operated by no one

const acting = async (actor: string, power: string, about: string | null) =>
  (await db.query<{ r: string | null }>(`SELECT circle_person.acting($1, $2, NULL, $3, '2026-10-24') AS r`, [actor, power, about])).rows[0].r

const unnamed = async (actor: string, payload: object) =>
  (await db.query<{ r: string | null }>('SELECT circle_person.unnamed($1, $2) AS r', [actor, payload])).rows[0].r

const refused = async (sql: string, params: unknown[], says: RegExp) => {
  await db.query('SAVEPOINT refused')
  await assert.rejects(db.query(sql, params), (e: Error & { code?: string }) => {
    assert.equal(e.code, '09000', e.message)
    assert.match(e.message, says)
    return true
  })
  await db.query('ROLLBACK TO SAVEPOINT refused')
}

before(async () => {
  await db.connect()
  // The slice's tests share one database: what this one makes, it undoes.
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  for (const id of ['brand', 'web', 'operations']) {
    await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $1) ON CONFLICT DO NOTHING', [id])
  }
  for (const [address, name] of [[hugo, 'Hugo'], [camille, 'Camille']]) {
    await db.query('INSERT INTO person.person (address, name) VALUES ($1, $2)', [address, name])
    await db.query(`INSERT INTO membership.member (address, status, since) VALUES ($1, 'active', '2024-01-10')`, [address])
  }
  for (const [address, name] of [[scribe, 'Scribe'], [courier, 'Courier'], [clerk, 'Clerk'], [keeper, 'Keeper'], [stray, 'Stray'], [orphan, 'Orphan']]) {
    await db.query(`INSERT INTO person.person (address, kind, name) VALUES ($1, 'agent', $2)`, [address, name])
  }
  await db.query(
    `INSERT INTO circle.role (id, circle, name) VALUES ('agents-lead', '*', 'Circle lead'), ('agents-manager', 'ag', 'Manager'), ('agents-finance', 'operations', 'Finance')
     ON CONFLICT DO NOTHING`,
  )
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('agents-lead', 'ag', 'agents-approve', 'm-2026-090/1', '2026-01-01', 'own'),
       ('agents-manager', 'ag', 'agents-approve', 'm-2026-090/2', '2026-01-01', NULL),
       ('agents-finance', 'ag', 'agents-approve', 'm-2026-090/3', '2026-01-01', 'web')`,
  )
  // The lead's is the default bundle's template: each circle holds its
  // own copy of it, on its lead, as one created that day does.
  for (const id of ['brand', 'web', 'operations']) {
    await db.query(`SELECT circle.furnish($1, '2026-01-01')`, [id])
  }
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES ('brand', $1, 'agents-lead'), ('ag', $2, 'agents-manager')`,
    [hugo, camille],
  )
  for (const agent of [scribe, clerk, keeper, stray, orphan]) {
    await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('brand', $1, 'agents-lead')`, [agent])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('operations', $1, 'agents-finance')`, [courier])
  await db.query(
    `INSERT INTO circle_person.operator (agent, person, grantee) VALUES
       ($1, $2, NULL), ($3, $4, NULL), ($5, NULL, 'agents-finance'), ($6, NULL, 'ag'), ($7, NULL, 'brand')`,
    [scribe, camille, courier, hugo, clerk, keeper, stray],
  )
  // Camille, a person, holds it as every known person does; every agent
  // here also holds brand's own copy of agents-lead, scoped to its own
  // seat, which `about` null asks nothing of, so each clears its own
  // gate and what decides it is its operator's (`unoperated`).
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('person', 'ag', 'agents-keep', 'm-2026-090/4', '2021-03-01', NULL),
       (circle.circle_role('brand', 'agents-lead'), 'ag', 'agents-keep', 'm-2026-090/5', '2021-03-01', 'own')`,
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('only an agent has an operator, and a person operating one is no agent', async () => {
  await refused(`INSERT INTO circle_person.operator (agent, person) VALUES ($1, $2)`, [hugo, camille], /only an agent has an operator/)
  await refused(`INSERT INTO circle_person.operator (agent, person) VALUES ($1, $2)`, [orphan, scribe], /a person of kind person, never an agent/)
  await assert.rejects(db.query(`SAVEPOINT two; INSERT INTO circle_person.operator (agent, person, grantee) VALUES ('${orphan}', '${camille}', 'agents-finance')`), /operator_check/)
  await db.query('ROLLBACK TO SAVEPOINT two')
  const { rows } = await db.query<{ a: string; o: string | null }>(
    'SELECT a, circle_person.operator_of(a) AS o FROM unnest($1::text[]) a ORDER BY a',
    [[scribe, clerk, keeper, orphan, hugo]],
  )
  assert.deepEqual(rows, [
    { a: clerk, o: 'role:agents-finance' },
    { a: hugo, o: null },
    { a: keeper, o: 'circle:ag' },
    { a: orphan, o: null },
    { a: scribe, o: `person:${camille}` },
  ])
})

test('an agent\'s entry names its operator, and one naming none or another is refused', async () => {
  assert.equal(await unnamed(scribe, { circle: 'brand', operator: `person:${camille}` }), null)
  assert.equal(await unnamed(clerk, { operator: 'role:agents-finance' }), null)
  assert.match((await unnamed(scribe, { circle: 'brand' }))!, /names no operator/)
  assert.match((await unnamed(scribe, { operator: `person:${hugo}` }))!, /another operator than the agent's own/)
  assert.match((await unnamed(orphan, {}))!, /the agent has no operator/)
  assert.match((await unnamed(orphan, { operator: `person:${camille}` }))!, /the agent has no operator/)
  assert.equal(await unnamed(hugo, {}), null, 'a person names no operator')
  assert.ok(!(await unnamed(scribe, { operator: `person:${hugo}` }))!.includes(hugo), 'it names no person')
})

test('an agent uses a power by a mandate only where its operator gives it', async () => {
  assert.equal(await acting(scribe, 'agents-approve', 'brand'), null, 'Camille, the manager, holds it over every circle')
  assert.equal(await acting(keeper, 'agents-approve', 'brand'), null, 'the assembly issued the mandate it holds')
  const person = await acting(courier, 'agents-approve', 'web')
  assert.match(person!, /its operator, a person, may not use agents-approve over web's records/)
  assert.ok(!person!.includes(hugo), 'it names no person')
  assert.match((await acting(clerk, 'agents-approve', 'brand'))!, /operated by agents-finance, which no mandate in force grants agents-approve over brand's records/)
  assert.match((await acting(stray, 'agents-approve', 'brand'))!, /operated by brand, which issued no mandate it holds for agents-approve/)
  assert.match((await acting(orphan, 'agents-approve', 'brand'))!, /an agent with no operator/)
})

test('an agent holds nothing its own mandates do not give it, whatever its operator holds', async () => {
  assert.match((await acting(scribe, 'agents-approve', 'web'))!, /the actor holds/)
  assert.equal(await acting(camille, 'agents-approve', 'web'), null, 'a person is judged as ever')
})

test('a mandate granted to person passes to an agent through a person operator alone, never a role\'s, a circle\'s or none', async () => {
  assert.equal(await acting(scribe, 'agents-keep', null), null, 'Camille, its operator, holds it as a person')
  assert.match((await acting(clerk, 'agents-keep', null))!, /operated by agents-finance, which no mandate in force grants agents-keep/)
  assert.match((await acting(stray, 'agents-keep', null))!, /operated by brand, which issued no mandate it holds for agents-keep/)
  assert.match((await acting(orphan, 'agents-keep', null))!, /an agent with no operator/)
})
