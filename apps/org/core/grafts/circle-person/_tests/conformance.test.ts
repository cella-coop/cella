// circle-person's conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone, and each guard's WHENs are
// its rules, compiled (core db's suite); its guards are SQL's alone, so
// no state is generated for them; and a fixture log holding each of its
// domain events at every version replays through its upcaster chain into
// its evolve (core models' `replays`). Run by `cella test conformance
// circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { unheld, unlisted } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, none, rules, upcasters, versions, type Event } from '../shared/models/index.ts'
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

// Circle-person's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'mandated', n: 1, agent: 'scribe@conformance', circle: 'assembly', scope: null, term: 1, date: '2041-02-03' } },
  { v: 1, event: { type: 'renewed', n: 2, agent: 'scribe@conformance', date: '2041-02-04' } },
  { v: 1, event: { type: 'withdrawn', n: 3, agent: 'scribe@conformance', date: '2041-02-05' } },
  { v: 1, event: { type: 'supported', n: 4, person: 'aide@conformance', circle: 'web', role: 'lead', organisation: 'Helpdesk', until: '2041-02-20', date: '2041-02-06' } },
  { v: 1, event: { type: 'unsupported', n: 5, person: 'aide@conformance', circle: 'web', role: 'lead', date: '2041-02-07' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), none())
  const mandates = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...mandates.supports.values()], [
    { person: 'aide@conformance', circle: 'web', role: 'lead', organisation: 'Helpdesk', granted: '2041-02-06', until: '2041-02-20', revoked: '2041-02-07' },
  ])
  assert.deepEqual([...mandates.agents.values()], [
    { agent: 'scribe@conformance', circle: 'assembly', scope: null, term: 1, granted: '2041-02-03', renewed: '2041-02-04', until: '2041-02-06', revoked: '2041-02-05' },
  ])
})
