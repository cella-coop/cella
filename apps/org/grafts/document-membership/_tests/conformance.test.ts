// Document-membership's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order, and each
// THEN its rule's words; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule and in the same words
// (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run
// by `cella test conformance document-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Marked, type Reading } from '../shared/models/index.ts'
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

test('every guard document-membership registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'document-membership'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')

// States near one the command's guard lets stand.
const near: Parameters<typeof vary<Reading>>[0] = {
  fitting: { member: sofia, named: 'statutes-v3', version: 'statutes-v3', read: today, actor: sofia, today },
  others: { member: [null, hugo], version: [null], read: [null, day('2026-10-23')], actor: [null, hugo] },
  absent: { version: null, read: null },
}

const states = (op: string) => vary(near, 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Document-membership's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it; a second reading of
// a version keeps the first day.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'read', n: 1, version: 'statutes-v3', member: sofia, date: '2026-10-23' } },
  { v: 1, event: { type: 'read', n: 2, version: 'statutes-v3', member: sofia, date: '2026-10-24' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Marked>())
  const readings = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...readings.values()], [{ version: 'statutes-v3', member: sofia, read: '2026-10-23' }])
})
