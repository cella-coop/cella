// Bringing an agent in, against the notary itself, on a database holding
// the app's core: whoever would answer for the operator it names brings
// the agent in, a person of kind agent with its name in the vault, and
// its operator's row as the write named it, operated by a person, by a
// role and by a circle. One brought in by someone who does not answer for
// the operator, by an agent, and at an address a person or an agent holds
// already is refused, naming no person, and says what would fix it. The
// log its adds wrote, folded by their SQL and replayed by evolve, is the
// same row for row. Run by `cella test slice circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import type { Deps } from '@cella/org-db'
import { addAgent, operated } from '../server/api/index.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'agent.example'
const ana = 'ana@agent.example' // operates the scribe herself
const lea = 'lea@agent.example' // holds the agent-keeper role
const bea = 'bea@agent.example' // sits in the web circle
const tom = 'tom@agent.example' // answers for nothing
const bot = 'bot@agent.example' // an agent already, operated by Ana
const [scribe, clerk, crier] = ['scribe@agent.example', 'clerk@agent.example', 'crier@agent.example']

const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')), operator: actor === bot ? `person:${ana}` : undefined })
const refusedAt = (c: { refused: { reason: string }[] }) => c.refused.map((r) => r.reason).join('; ')
const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
const operator = (agent: string) =>
  one<{ circle: string; person: string | null; grantee: string | null; added: string | null; o: string | null }>(
    `SELECT circle, person, grantee, to_char(added, 'YYYY-MM-DD') AS added, circle_person.operator_of(agent) AS o FROM circle_person.operator WHERE agent = $1`,
    [agent],
  )

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(
    `INSERT INTO person.person (address, kind, name) VALUES ($1, 'person', 'Ana'), ($2, 'person', 'Léa'), ($3, 'person', 'Béa'), ($4, 'person', 'Tom'), ($5, 'agent', 'Bot')`,
    [ana, lea, bea, tom, bot],
  )
  for (const who of [ana, lea, bea, tom, bot]) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  const root = (await one<{ id: string }>('SELECT circle.assembly() AS id')).id
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('agent-keeper', $1, 'Keeper'), ('agent-web', 'web', 'Webber')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'agent-keeper'), ('web', $3, 'agent-web')`, [root, lea, bea])
  for (const power of ['keep-profile', 'keep-agents']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('person', $1, $2, $3, '2025-01-01') ON CONFLICT DO NOTHING`, [root, power, `a-test/${power}`])
  }
  await db.query(`INSERT INTO circle_person.operator (agent, person) VALUES ($1, $2)`, [bot, ana])
  await db.query(`INSERT INTO circle_person.agent_mandate (agent, term, granted, until) VALUES ($1, 1, '2026-10-24', '2026-10-26')`, [bot])
})

after(async () => {
  await db.end()
})

test('whoever answers for its operator brings an agent in, operated by a person, a role and a circle', async () => {
  const byAna = await addAgent([{ agent: scribe, name: 'Scribe' }], as(ana))
  assert.equal(refusedAt(byAna), '')
  assert.deepEqual(await operator(scribe), { circle: (await one<{ id: string }>('SELECT circle.assembly() AS id')).id, person: ana, grantee: null, added: '2026-10-24', o: `person:${ana}` }, 'the actor operates it where the write names no operator')
  assert.deepEqual(await one('SELECT kind, name FROM person.person WHERE address = $1', [scribe]), { kind: 'agent', name: 'Scribe' })
  const entry = await one<{ form: Record<string, unknown> }>(`SELECT form FROM cella.log WHERE op = 'circle-person:agent:add' ORDER BY n DESC LIMIT 1`)
  assert.equal(entry.form.operated, `person:${ana}`)
  assert.ok(!JSON.stringify(entry.form).includes('Scribe'), 'its name is committed to, never in the log')

  assert.equal(refusedAt(await addAgent([{ agent: clerk, name: 'Clerk', operated: 'role:agent-keeper' }], as(lea))), '', 'a holder of the role answers for it')
  assert.deepEqual(await operator(clerk), { circle: (await operator(scribe)).circle, person: null, grantee: 'agent-keeper', added: '2026-10-24', o: 'role:agent-keeper' })
  assert.equal(refusedAt(await addAgent([{ agent: crier, name: 'Crier', operated: 'circle:web', circle: 'web' }], as(bea))), '', 'a seat of the circle answers for it')
  assert.deepEqual(await operator(crier), { circle: 'web', person: null, grantee: 'web', added: '2026-10-24', o: 'circle:web' })
  assert.deepEqual(await one('SELECT circle, kind FROM person.person WHERE address = $1', [crier]), { circle: 'web', kind: 'agent' })
})

test('one brought in by someone who does not answer for its operator, by an agent, or at a taken address is refused, naming no person', async () => {
  const tom_ = refusedAt(await addAgent([{ agent: 'a1@agent.example', name: 'A1', operated: 'role:agent-keeper' }], as(tom)))
  assert.match(tom_, /the actor does not answer for the operator it names, as a holder of agent-keeper does/)
  assert.match(refusedAt(await addAgent([{ agent: 'a2@agent.example', name: 'A2', operated: 'circle:web' }], as(lea))), /as a seat of web does/)
  const other = refusedAt(await addAgent([{ agent: 'a3@agent.example', name: 'A3', operated: `person:${ana}` }], as(tom)))
  assert.match(other, /as the person operating it does/)
  assert.ok(!other.includes(ana) && !tom_.includes(tom), 'it names no person')
  assert.match(refusedAt(await addAgent([{ agent: 'a4@agent.example', name: 'A4', operated: `person:${ana}` }], as(bot))), /an agent brings no agent in/)
  assert.match(refusedAt(await addAgent([{ agent: 'a5@agent.example', name: 'A5', operated: `person:${bot}` }], as(ana))), /no person of kind person, role or circle the org holds/)
  assert.match(refusedAt(await addAgent([{ agent: tom, name: 'Tom' }], as(ana))), /the address is taken already, by a person/)
  assert.match(refusedAt(await addAgent([{ agent: scribe, name: 'Scribe' }], as(ana))), /the address is taken already, by an agent/)
  const named = await addAgent([{ agent: 'a6@agent.example', name: 'A6', circle: 'Web' }], as(ana))
  assert.match(refusedAt(named), /^no circle Web: an agent names its owning circle by its id/, 'a circle named by its name, not its id, is refused')
  assert.match(named.refused[0]?.fix ?? '', /Choose a circle the org has, by its id/)
  const { rows } = await db.query(`SELECT address FROM person.person WHERE address LIKE 'a_@agent.example'`)
  assert.deepEqual(rows, [], 'none of them entered anyone')
})

test('the log its adds wrote folds and replays to the same operators, row for row', async () => {
  const { rows } = await db.query<{ n: string; op: string; actor: string; date: string; payload: Record<string, unknown> }>(
    `SELECT n, op, actor, to_char(date, 'YYYY-MM-DD') AS date, form AS payload FROM cella.log WHERE op = 'circle-person:agent:add' ORDER BY n`,
  )
  assert.equal(rows.length, 3)
  const log: Entry[] = rows.map((r) => ({ n: Number(r.n), op: r.op, actor: r.actor, date: r.date, payload: r.payload, v: versions }))
  assert.deepEqual(await operated(db, replay(log).operators, [scribe, clerk, crier]), [])
  // Folded by its SQL into rows of their own, once the live ones are
  // set aside, the same again.
  await db.query('BEGIN')
  try {
    await db.query(`DELETE FROM circle_person.operator WHERE agent = ANY($1)`, [[scribe, clerk, crier]])
    await db.query(`DELETE FROM person.person WHERE address = ANY($1)`, [[scribe, clerk, crier]])
    for (const r of rows) {
      await db.query('SELECT circle_person.fold_add($1)', [{ n: Number(r.n), op: r.op, actor: r.actor, date: r.date, cause: null, payload: r.payload }])
    }
    assert.deepEqual(await operated(db, replay(log).operators, [scribe, clerk, crier]), [])
    assert.deepEqual(await one('SELECT kind, name FROM person.person WHERE address = $1', [crier]), { kind: 'agent', name: 'redacted' })
  } finally {
    await db.query('ROLLBACK')
  }
})
