// Payslip-transaction's conformance: every guard it registers is one
// its pg driver lists, from its rules or SQL's alone; each guard's
// WHENs are its rules, compiled, token for token and in order, and each
// THEN its rule's words; and over generated states, the compiled SQL,
// run by Postgres, refuses and allows as `decide` does in TypeScript,
// by the same rule and in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version
// replays through its upcaster chain into its evolve (core models'
// `replays`). Run by `cella test conformance payslip-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Link, type Posting } from '../shared/models/index.ts'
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

test('every guard payslip-transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'payslip-transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const days = [day('2026-10-30'), day('2026-10-31')]

// States near one each command's guard lets stand.
const posting = {
  fitting: { month: '2026-10', event: 'accrual', run: '2026-10', claimed: 'en-0001', entry: 'en-0001', dated: days[1], due: days[1] } satisfies Posting,
  others: { month: [null, '2026-09'], event: ['payment'], claimed: [null, 'en-0002'], entry: [null], dated: [null, days[0]], due: [null, days[0]] },
  absent: { run: null, entry: null, dated: null },
}
const near = { 'payslip:run:approve': posting, 'payslip:run:pay': posting } as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Payslip-transaction's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'accrued', n: 1, entry: 'je-1', month: '2041-03' } },
  { v: 1, event: { type: 'disbursed', n: 2, entry: 'je-2', month: '2041-03' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Link>())
  const postings = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...postings.values()], [
    { entry: 'je-1', month: '2041-03', event: 'accrual' },
    { entry: 'je-2', month: '2041-03', event: 'payment' },
  ])
})
