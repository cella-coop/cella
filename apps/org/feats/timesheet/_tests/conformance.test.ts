// Timesheet's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, key, rules, upcasters, versions, type Approving, type Correcting, type Event, type Evolved, type Logging, type Submitting } from '../shared/models/index.ts'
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

test('every guard timesheet registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'timesheet'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one each command's guard lets stand.
const near = {
  'timesheet:entry:log': {
    fitting: { member: sofia, day: day('2026-10-23'), actor: sofia, today: day('2026-10-24') } satisfies Logging,
    others: { member: [hugo, null], day: [day('2026-10-24'), day('2026-10-25')], actor: [null, hugo] },
  },
  'timesheet:period:submit': {
    fitting: { member: sofia, month: '2026-10', circle: 'web', actor: sofia, period: sofia, submitted: day('2026-11-01'), entries: 3 } satisfies Submitting,
    others: { member: [hugo, null], month: ['2026-09'], circle: ['root'], actor: [null, hugo], period: [null], submitted: [null], entries: [0, 3] },
    absent: { period: null, submitted: null, entries: null },
  },
  'timesheet:period:approve': {
    fitting: { month: '2026-10', circle: 'web', member: sofia, approved: day('2026-11-02'), approver: hugo, end: day('2026-11-01'), actor: hugo, today: day('2026-11-02') } satisfies Approving,
    others: { month: [null, '2026-09'], circle: ['root'], member: [hugo], approved: [null, day('2026-11-01')], approver: [null, sofia, hugo], actor: [null, sofia], end: [day('2026-11-03')] },
    absent: { member: null, approved: null, approver: null, end: null },
  },
  'timesheet:entry:correct': {
    fitting: { named: 'en-1', entry: 'en-1', member: sofia, actor: sofia } satisfies Correcting,
    others: { named: [null, 'en-2'], member: [hugo, null], actor: [null, hugo] },
    absent: { entry: null, member: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on one entry
// logged, corrected, and its member's month submitted, approved and
// erased.
const minutes = { $commit: 'a1'.repeat(32) }
const corrected = { $commit: 'b2'.repeat(32) }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'logged', n: 1, entry: 'en-1', circle: 'ci-1', member: sofia, day: '2026-11-02', minutes, billable: true, note: 'Design review' } },
  { v: 1, event: { type: 'corrected', n: 2, entry: 'en-1', member: sofia, minutes: corrected } },
  { v: 1, event: { type: 'submitted', n: 3, member: sofia, month: '2026-11', circle: 'ci-1', day: '2026-11-05' } },
  { v: 1, event: { type: 'approved', n: 4, member: sofia, month: '2026-11', circle: 'ci-1', day: '2026-11-06', approver: hugo } },
  { v: 1, event: { type: 'erased', n: 5, member: sofia } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((s, e) => evolve(s, e), { entries: new Map(), months: new Map() } as Evolved)
  const sheets = replays({ versions, upcasters, fold }, log)
  assert.equal(sheets.months.get(key({ member: sofia, month: '2026-11', circle: 'ci-1' }))?.approved, '2026-11-06')
  assert.equal(sheets.entries.get('en-1')?.committed.length, 0)
})
