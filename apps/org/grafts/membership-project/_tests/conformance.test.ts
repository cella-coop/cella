// Membership-project's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the
// same rule and in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Placing, type Event, type Evolved } from '../shared/models/index.ts'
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

test('every guard membership-project registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'membership-project'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// States near one each command's guard lets stand.
const near = {
  'membership-project:project:place': {
    fitting: { named: 'pr-0001', project: 'pr-0001', archived: null, inactive: null } satisfies Placing,
    others: { named: [null, 'pr-0002'], archived: [day('2026-10-24')], inactive: ['lea@test.example'] },
    absent: { project: null, archived: null, inactive: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Membership-project's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it: `crewed`, the
// frozen v1 of the op before its rename, empties what `placed` set, as
// evolve reads it as `placed`.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'shared', n: 1, id: 1, project: 'pr-1', member: 'lea@test.example', currency: 'EUR', amount: 60000, granted: '2026-10-24' } },
  { v: 1, event: { type: 'placed', n: 2, project: 'pr-1', lead: 'lea@test.example', members: ['lea@test.example'] } },
  { v: 1, event: { type: 'placed', n: 3, project: 'pr-2', lead: 'lea@test.example', members: [] } },
  { v: 1, event: { type: 'crewed', n: 4, project: 'pr-2', lead: null, members: [] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((s, e) => evolve(s, e), { shares: new Map(), placed: new Map() } as Evolved)
  const state = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...state.shares.values()], [{ id: 1, project: 'pr-1', member: 'lea@test.example', currency: 'EUR', amount: 60000, granted: '2026-10-24' }])
  assert.deepEqual([...state.placed.values()], [{ project: 'pr-1', lead: 'lea@test.example', members: ['lea@test.example'] }])
})
