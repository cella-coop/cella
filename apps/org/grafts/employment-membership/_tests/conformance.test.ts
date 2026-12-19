// Employment-membership's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order, and each
// THEN its rule's words; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule and in the same words
// (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run
// by `cella test conformance employment-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Opened, type Opening, type Serving } from '../shared/models/index.ts'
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

test('every guard employment-membership registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'employment-membership'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [ines, hugo] = ['ines@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const eve = day('2026-10-23')
const hired = day('2025-09-01')

// States near one each command's guard lets stand.
const near = {
  'membership:member:apply': {
    fitting: { worker: ines, start: hired, until: null, joins: day('2026-09-01'), yearAgo: day('2025-10-24'), today } satisfies Serving,
    others: { until: [eve, today, day('2026-12-31')], start: [day('2025-10-24'), day('2025-10-25')] },
    absent: { worker: null, start: null, until: null },
  },
  'employment-membership:candidacy:open': {
    fitting: {
      worker: ines,
      employee: ines,
      start: hired,
      status: 'invited',
      applied: today,
      candidacy: ines,
      opened: today,
      from: hired,
      to: eve,
      shares: 20,
      askedFrom: hired,
      askedTo: eve,
      asked: 20,
      actor: ines,
      today,
      eve,
    } satisfies Opening,
    others: {
      worker: [null, hugo],
      employee: [null],
      start: [null, day('2025-08-01')],
      status: [null, 'active', 'exited'],
      applied: [null, eve],
      candidacy: [null],
      opened: [null, eve],
      from: [null, day('2025-09-02')],
      to: [today],
      shares: [10],
      askedFrom: [day('2025-09-02')],
      asked: [10],
      actor: [null, hugo],
    },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 600, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Employment-membership's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'opened', n: 1, worker: ines, from: '2025-09-01', to: '2026-08-31', shares: 20, date: '2026-09-01' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Opened>())
  const candidacies = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...candidacies.values()], [{ worker: ines, from: '2025-09-01', to: '2026-08-31', shares: 20, opened: '2026-09-01' }])
})
