// Invoice-transaction's conformance: every guard it registers is one
// its pg driver lists, from its rules or SQL's alone, and each listed
// SQL's alone says why (core db's suite). It declares no rule, so no
// state is generated for TypeScript and SQL to agree over; and a
// fixture log holding each of its domain events at every version
// replays through its upcaster chain into its evolve (core models'
// `replays`). Its guards, SQL's alone, say their reason and their fix,
// and no rule's words could drift from theirs (core db's `unsaid`). Run
// by `cella test conformance invoice-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { replays, type Written } from '@cella/org-models'
import { unheld, unlisted, unsaid } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Link } from '../shared/models/index.ts'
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

test('every guard invoice-transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'invoice-transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('its guards are SQL\'s alone and it declares no rule, so no refusal of its says a rule\'s words to drift from', () => {
  assert.equal(rules.length, 0)
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// Invoice-transaction's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'billed', n: 1, entry: 'je-1', invoice: 'T-1' } },
  { v: 1, event: { type: 'received', n: 2, entry: 'je-2', invoice: 'T-1', payment: 7 } },
  { v: 1, event: { type: 'credited', n: 3, entry: 'je-3', invoice: 'T-2' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Link>())
  const postings = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...postings.values()], [
    { entry: 'je-1', invoice: 'T-1', event: 'issue', payment: null },
    { entry: 'je-2', invoice: 'T-1', event: 'payment', payment: 7 },
    { entry: 'je-3', invoice: 'T-2', event: 'void', payment: null },
  ])
})
