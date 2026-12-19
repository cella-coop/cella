// Account-transaction's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule and in the same words,
// each guard's THENs its rules' words (core db's suite); and a
// fixture log holding its domain event at every version replays through
// its upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance account-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { rules, type Carrying } from '../shared/models/index.ts'
import { evolve, upcasters, versions, type Carry, type Event } from '../shared/models/evolve.ts'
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

test('every guard account-transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'account-transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const days = [day('2026-01-01'), day('2026-01-02')]

// States near one each command's guard lets stand.
const near = {
  'account-transaction:entry:carry': {
    fitting: { named: 'en-0001', entry: 'en-0001', dated: days[0], date: days[0], unopened: null } satisfies Carrying,
    others: { dated: [null, days[1]], date: [null, days[1]] },
    absent: { entry: null, dated: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Account-transaction's fixture log: its domain event at every version,
// from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'carried', n: 1, entry: 'je-1', date: '2041-01-31', opened: ['6064'] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Carry>())
  const carries = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...carries.values()], [{ entry: 'je-1', date: '2041-01-31', opened: ['6064'] }])
})
