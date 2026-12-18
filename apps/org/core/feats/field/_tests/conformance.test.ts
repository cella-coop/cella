// Field's conformance: its guards are those its driver lists, from rules;
// its WHENs are its rules, compiled, token for token and in order, and
// each THEN its rule's words; and over generated states, the compiled SQL,
// run by Postgres, refuses and allows as `decide` does in TypeScript, by
// the same rule and in the same words (core db's suite); and a fixture log holding each of its domain events at every
// version replays through its upcaster chain into its evolve (core
// models' `replays`). Run by `cella test conformance field`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, rules, upcasters, versions, type Defining, type Event, type Evolved, type Filling } from '../shared/models/index.ts'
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

test('every guard field registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'field'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// States near one each lets stand: a define naming a circle, a kind a
// field socket plugs, a type of core's, and the field the write made; a fill on a record of a kind
// that plugs the field socket.
const near = {
  'field:field:define': {
    fitting: { circle: 'web', kind: 'tasks', socket: 'tasks', types: 'text, number, money, date', type: 'number', made: 'fd-0001' } satisfies Defining,
    others: { kind: ['people'], socket: [null], type: ['percent', 'date'], made: [null] },
    absent: { circle: null },
  },
  'field:value:fill': {
    fitting: { socket: 'tasks', field: 'fd-0001', kind: 'tasks', circle: 'web', type: 'number' } satisfies Filling,
    others: { socket: [null] },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today: an estimate
// defined on Web's tasks, set on a task and cleared.
const estimate = { id: 'fd-0001', circle: 'web', kind: 'tasks', name: 'Estimate', type: 'number', definer: 'sofia@lanterne.example', defined: '2041-02-03' }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'defined', n: 1, field: estimate } },
  { v: 1, event: { type: 'filled', n: 2, fill: { id: 'fv-0001', field: 'fd-0001', record: 'tasks/t-0001', circle: 'web', value: 3 } } },
  { v: 1, event: { type: 'filled', n: 3, fill: { id: 'fv-0002', field: 'fd-0001', record: 'tasks/t-0001', circle: 'web', value: null } } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce<Evolved>((s, e) => evolve(s, e), { fields: new Map(), values: new Map() })
  const state = replays({ versions, upcasters, fold }, log)
  assert.deepEqual(state.fields.get('fd-0001'), estimate)
  assert.deepEqual([...state.values.values()].map((v) => [v.id, v.value]), [['fv-0001', 3], ['fv-0002', null]])
})
