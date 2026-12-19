// Document-meeting's conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, and each
// THEN its rule's words; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule and in the same words
// (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance document-meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Kept, type Minuting } from '../shared/models/index.ts'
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

test('every guard document-meeting registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'document-meeting'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// States near one the command's guard lets stand.
const near: Parameters<typeof vary<Minuting>>[0] = {
  fitting: { meeting: 'mt-0001', named: 'minutes-ag-2026-06-20', minutes: 'minutes-ag-2026-06-20' },
  others: { named: [null, 'rate-card-2027'], minutes: [null, 'rate-card-2027'] },
  absent: { minutes: null },
}

const states = (op: string) => vary(near, 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Document-meeting's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'kept', n: 1, meeting: 'ag-2026-06-20', document: 'minutes-ag-2026-06-20' } },
  { v: 1, event: { type: 'kept', n: 2, meeting: 'ag-2026-10-31', document: 'minutes-ag-2026-10-31' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Kept>())
  const minutes = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...minutes.values()], [
    { meeting: 'ag-2026-06-20', document: 'minutes-ag-2026-06-20' },
    { meeting: 'ag-2026-10-31', document: 'minutes-ag-2026-10-31' },
  ])
})
