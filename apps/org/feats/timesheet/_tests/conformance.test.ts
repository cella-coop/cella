// Timesheet's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Approving, type Correcting, type Logging, type Submitting } from '../shared/models/index.ts'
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

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one each command's guard lets stand.
const near = {
  'timesheet:entry:log': {
    fitting: { member: sofia, day: day('2026-10-23'), actor: sofia, today: day('2026-10-24') } satisfies Logging,
    others: { member: [hugo, null], day: [day('2026-10-24'), day('2026-10-25')], actor: [null, hugo] },
  },
  'timesheet:period:submit': {
    fitting: { member: sofia, actor: sofia, period: sofia, submitted: day('2026-11-01'), entries: 3 } satisfies Submitting,
    others: { member: [hugo, null], actor: [null, hugo], period: [null], submitted: [null], entries: [0, 3] },
    absent: { period: null, submitted: null, entries: null },
  },
  'timesheet:period:approve': {
    fitting: { member: sofia, approved: day('2026-11-02'), approver: hugo, end: day('2026-11-01'), actor: hugo, today: day('2026-11-02') } satisfies Approving,
    others: { approved: [null, day('2026-11-01')], approver: [null, sofia, hugo], actor: [null, sofia], end: [day('2026-11-03')] },
    absent: { member: null, approved: null, approver: null, end: null },
  },
  'timesheet:entry:correct': {
    fitting: { entry: 'en-1', member: sofia, actor: sofia } satisfies Correcting,
    others: { member: [hugo, null], actor: [null, hugo] },
    absent: { entry: null, member: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
