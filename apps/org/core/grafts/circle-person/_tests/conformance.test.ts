// circle-person's conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled or each sqlOnly at its place, and each THEN its rule's
// words (core db's suite); over generated states, the compiled SQL of the
// guard that brings an agent in, run by Postgres, refuses and allows as
// `decide` does, by the same rule, its others SQL's alone, so no state is
// generated for them; and a fixture log holding each of its domain events
// at every version replays through its upcaster chain into its evolve
// (core models' `replays`). Run by `cella test conformance circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { day, replays, type Written } from '@cella/org-models'
import { evolve, none, rules, upcasters, versions, type Adding, type Event } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('every guard circle-person registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'circle-person'`)
  assert.ok(rows.length)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

const [today, yesterday] = [day('2041-02-03'), day('2041-02-02')]

// States near one the guard that brings an agent in lets stand. The
// notary sets an actor for every guard it runs, so whether it is an
// agent, and answers, is never unknown.
const near = {
  'circle-person:agent:add': {
    fitting: { agentActor: false, operated: 'role:keeper', kind: 'agent', held: 'role:keeper', added: today, answers: true, answerer: 'a holder of keeper', today } satisfies Adding,
    others: { agentActor: [true], operated: [null, 'circle:web'], kind: [null, 'person'], held: [null, 'person:ana@conformance'], added: [null, yesterday], answers: [false] },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards.filter((g) => 'on' in g && g.on.some((op) => op in near))) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// Circle-person's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'added', n: 1, agent: 'scribe@conformance', circle: 'assembly', operated: 'role:keeper', date: '2041-02-02' } },
  { v: 1, event: { type: 'mandated', n: 2, agent: 'scribe@conformance', circle: 'assembly', scope: null, term: 1, date: '2041-02-03' } },
  { v: 1, event: { type: 'renewed', n: 3, agent: 'scribe@conformance', date: '2041-02-04' } },
  { v: 1, event: { type: 'withdrawn', n: 4, agent: 'scribe@conformance', date: '2041-02-05' } },
  { v: 1, event: { type: 'supported', n: 5, person: 'aide@conformance', circle: 'web', role: 'lead', organisation: 'Helpdesk', until: '2041-02-20', date: '2041-02-06' } },
  { v: 1, event: { type: 'unsupported', n: 6, person: 'aide@conformance', circle: 'web', role: 'lead', date: '2041-02-07' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), none())
  const mandates = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...mandates.supports.values()], [
    { person: 'aide@conformance', circle: 'web', role: 'lead', organisation: 'Helpdesk', granted: '2041-02-06', until: '2041-02-20', revoked: '2041-02-07' },
  ])
  assert.deepEqual([...mandates.operators.values()], [
    { agent: 'scribe@conformance', circle: 'assembly', person: null, grantee: 'keeper', added: '2041-02-02' },
  ])
  assert.deepEqual([...mandates.agents.values()], [
    { agent: 'scribe@conformance', circle: 'assembly', scope: null, term: 1, granted: '2041-02-03', renewed: '2041-02-04', until: '2041-02-06', revoked: '2041-02-05' },
  ])
})
