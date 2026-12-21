// Expense-transaction's conformance: every guard it registers is one
// its pg driver lists, from its rules or SQL's alone; each guard's
// WHENs are its rules, compiled, token for token and in order, and each
// THEN its rule's words; and over generated states, the compiled SQL,
// run by Postgres, refuses and allows as `decide` does in TypeScript,
// by the same rule and in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version
// replays through its upcaster chain into its evolve (core models'
// `replays`). Run by `cella test conformance expense-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { rules, type Posted } from '../shared/models/rules.ts'
import { evolve, upcasters, versions, type Event, type Link } from '../shared/models/evolve.ts'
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

test('every guard expense-transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'expense-transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const days = [day('2026-10-23'), day('2026-10-24')]

// States near one each command's guard lets stand.
const near: Parameters<typeof vary<Posted>>[0] = {
  fitting: { named: 'ex-0001', event: 'charge', expense: 'ex-0001', claimed: 'je-0001', entry: 'je-0001', dated: days[1], day: days[1] },
  others: { named: [null, 'ex-0002'], event: ['payment'], claimed: [null, 'je-0002'], entry: [null], dated: [null, days[0]], day: [null, days[0]] },
  absent: { expense: null, entry: null, dated: null, day: null },
}

const states = (op: string) => vary(near, 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Expense-transaction's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'charged', n: 1, entry: 'je-1', expense: 'ex-1' } },
  { v: 1, event: { type: 'paid', n: 2, entry: 'je-2', expense: 'ex-1' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Link>())
  const postings = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...postings.values()], [
    { entry: 'je-1', expense: 'ex-1', event: 'charge' },
    { entry: 'je-2', expense: 'ex-1', event: 'payment' },
  ])
})
