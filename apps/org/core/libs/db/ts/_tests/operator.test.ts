// An agent's write against the notary itself: `write` names the agent's
// operator (`Deps.operator`) in the payload the log commits to,
// `operator`, readable in the entry's form, and the notary refuses an
// agent's write naming none or another than its own, on a command with
// a power or none; a person's names none. An agent's call of several
// items names it in each item's payload, as its single write does. Run
// by `cella test slice db`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import { call, write, type Deps } from '../src/index.ts'

const db = new pg.Client()
const scope = 'operator.example'
const ada = 'ada@operator.example'
const bot = 'bot@operator.example'
const as = (actor: string, operator?: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')), operator })
const profile = (who: string, name: string, payload: Record<string, unknown> = {}) => ({
  op: 'person:person:profile' as const,
  request: { person: who, name },
  state: async (tx: { query: (text: string, values?: unknown[]) => Promise<unknown> }) => {
    await tx.query('UPDATE person.person SET name = $2 WHERE address = $1', [who, name])
    return null
  },
  payload: () => ({ person: who, fields: ['name'], ...payload }),
})
const form = async (entry: number) => (await db.query<{ form: Record<string, unknown> }>('SELECT form FROM cella.log WHERE n = $1', [entry])).rows[0].form

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, kind, name) VALUES ($1, 'person', 'Ada'), ($2, 'agent', 'Bot')`, [ada, bot])
  for (const who of [ada, bot]) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('operator-keeper', $1, 'Keeper')`, [root])
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('operator-keeper', $1, 'keep-profile', 'm-test/operator', '2025-01-01')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'operator-keeper'), ($1, $3, 'operator-keeper')`, [root, ada, bot])
  await db.query(`INSERT INTO circle_person.operator (agent, person) VALUES ($1, $2)`, [bot, ada])
  // Every agent's write needs its operator's mandate in force (circle-person, "Agents").
  await db.query(`INSERT INTO circle_person.agent_mandate (agent, term, granted, until) VALUES ($1, 1, '2026-10-24', '2026-10-26')`, [bot])
})

after(async () => {
  await db.end()
})

test("an agent's write names its operator in what the log commits to", async () => {
  const done = await write(as(bot, `person:${ada}`), profile(bot, 'Scribe'))
  assert.equal(done.state, 'settled', (done as { reason?: string }).reason)
  assert.equal((await form((done as { entry: number }).entry)).operator, `person:${ada}`)
  const own = await write(as(ada), profile(ada, 'Ada Lovelace'))
  assert.equal(own.state, 'settled', (own as { reason?: string }).reason)
  assert.equal((await form((own as { entry: number }).entry)).operator, undefined, "a person's write names no operator")
})

test("the notary refuses an agent's write naming no operator, or another", async () => {
  const none = await write(as(bot), profile(bot, 'Scribe'))
  assert.equal(none.state, 'refused')
  assert.match((none as { reason: string }).reason, /is an agent's write, and its entry names no operator/)
  const other = await write(as(bot, 'role:operator-keeper'), profile(bot, 'Scribe'))
  assert.equal(other.state, 'refused')
  assert.match((other as { reason: string }).reason, /another operator than the agent's own/)
})

test('a payload naming an operator of its own is refused before it is signed', async () => {
  await assert.rejects(write(as(bot, `person:${ada}`), profile(bot, 'Scribe', { operator: `person:${ada}` })), /carries an operator of its own/)
})

test("an agent's write of a command with no power names its operator too, as a vote's must", async () => {
  // A command with a fold and no power, as a vote and an action a motion
  // cites are: core's agent check attaches to it by its fold alone.
  await db.query(`INSERT INTO cella.fold (op, owner, version, fn, since) VALUES ('operator:test:note', 'circle-person', 1, 'circle_person.human(jsonb)', 1)`)
  const note = (payload: Record<string, unknown> = {}) => ({
    op: 'operator:test:note' as never,
    request: { note: 'kept' },
    state: async () => null,
    payload: () => ({ note: 'kept', ...payload }),
  })
  const none = await write(as(bot), note())
  assert.equal(none.state, 'refused')
  assert.match((none as { reason: string }).reason, /operator:test:note is an agent's write, and its entry names no operator/)
  const other = await write(as(bot, 'role:operator-keeper'), note())
  assert.equal(other.state, 'refused')
  assert.match((other as { reason: string }).reason, /another operator than the agent's own/)
  const named = await write(as(bot, `person:${ada}`), note())
  assert.equal(named.state, 'settled', (named as { reason?: string }).reason)
  assert.equal((await form((named as { entry: number }).entry)).operator, `person:${ada}`)
})

test("an agent's call of several items names its operator in each item's payload", async () => {
  const done = await call(as(bot, `person:${ada}`), 'person:person:profile', false, [profile(bot, 'Scribe'), profile(bot, 'Clerk')])
  assert.deepEqual(done.refused, [])
  assert.equal(done.applied.length, 2)
  const items = (await form(done.entry as number)).$call as Record<string, unknown>[]
  assert.deepEqual(items.map((i) => i.operator), [`person:${ada}`, `person:${ada}`])
  const own = await call(as(ada), 'person:person:profile', false, [profile(ada, 'Ada'), profile(ada, 'Ada Lovelace')])
  assert.deepEqual(own.refused, [])
  const theirs = (await form(own.entry as number)).$call as Record<string, unknown>[]
  assert.deepEqual(theirs.map((i) => i.operator), [undefined, undefined], "a person's call names no operator")
})

test("an item of an agent's call naming an operator of its own is refused, as a single write's payload is", async () => {
  const head = async () => (await db.query<{ n: string }>('SELECT n FROM cella.head')).rows[0].n
  const was = await head()
  const items = [profile(bot, 'Scribe'), profile(bot, 'Clerk', { operator: `person:${ada}` })]
  await assert.rejects(call(as(bot, `person:${ada}`), 'person:person:profile', false, items), /carries an operator of its own/)
  assert.equal(await head(), was, 'the call is no entry')
})
