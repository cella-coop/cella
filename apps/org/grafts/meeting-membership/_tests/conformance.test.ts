// Meeting-membership's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the
// same rule and in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance meeting-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Marked, type Marking, type Seating } from '../shared/models/index.ts'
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

test('every guard meeting-membership registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'meeting-membership'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [malik, thomas] = ['malik@lanterne.example', 'thomas@lanterne.example']

// States near one each command's guard lets stand.
const seating = {
  fitting: { named: 'mt-0001', meeting: 'mt-0001', circle: 'brand', day: day('2026-10-26'), actor: malik } satisfies Seating,
  others: { meeting: [null], actor: [null, thomas] },
  absent: { meeting: null, circle: null, day: null },
}
const near = {
  'meeting-membership:attendance:mark': {
    fitting: { member: malik, actor: malik } satisfies Marking,
    others: { member: [null, thomas], actor: [null, thomas] },
  },
  'meeting:item:add': seating,
  'meeting:item:move': seating,
  'meeting:item:remove': seating,
  'meeting-membership:attendance:record': seating,
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Meeting-membership's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it; a later mark of
// the same member at the same meeting wins.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'marked', n: 1, meeting: 'coord-2026-10-12', member: 'sacha@lanterne.example', status: 'excused', date: '2026-10-10', actor: 'sacha@lanterne.example' } },
  { v: 1, event: { type: 'marked', n: 2, meeting: 'coord-2026-10-12', member: 'sacha@lanterne.example', status: 'present', date: '2026-10-12', actor: 'malik@lanterne.example' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Marked>())
  const marks = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...marks.values()], [{ meeting: 'coord-2026-10-12', member: 'sacha@lanterne.example', status: 'present', marked: '2026-10-12', by: 'malik@lanterne.example' }])
})
