// Bill's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite); and its lifecycle's SQL,
// the CHECK on its status and its trigger's moves, is the lifecycle's,
// and judges as it does. Run by `cella test conformance bill`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, lifecycleDisagreeing, lifecycleUnheld, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, status, type Judged } from '../src/models/index.ts'
import { guards } from '../src/drivers/rules.ts'

const dir = new URL('../../sql/', import.meta.url)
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

test('every guard bill registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'bill'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const days = [day('2026-10-23'), today]

// States near one each command's guard lets stand.
const fitting: Judged = {
  id: 'bi-0001',
  status: 'recorded',
  recorded: today,
  recorder: sofia,
  approved: null,
  approver: null,
  paid: null,
  total: 18000,
  merged: false,
  amount: null,
  actor: sofia,
  today,
}
const absent = { id: null, status: null, recorded: null, recorder: null, approved: null, approver: null, paid: null, total: null }
const near: Record<string, Parameters<typeof vary<Judged>>[0]> = {
  'bill:bill:record': { fitting, others: { recorded: days, recorder: [hugo], merged: [true], actor: [null, hugo] }, absent },
  'bill:bill:approve': {
    fitting: { ...fitting, recorded: days[0], status: 'approved', approved: today, approver: hugo, amount: 18000, actor: hugo },
    others: { status: ['recorded', 'paid'], approved: [null, days[0]], approver: [null, sofia, hugo], actor: [null, sofia], amount: [null, 15000], total: [15000] },
    absent,
  },
  'bill:bill:pay': {
    fitting: { ...fitting, recorded: days[0], status: 'paid', approved: days[0], approver: hugo, paid: today, amount: 18000, actor: hugo },
    others: { status: ['approved'], paid: [null, days[0]], amount: [null, 15000], total: [15000] },
    absent,
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

test('its CHECK and its trigger\'s moves are its lifecycle\'s, and judge every pair of statuses as it does', async () => {
  assert.deepEqual(lifecycleUnheld(sql, status), [])
  assert.deepEqual(await lifecycleDisagreeing(db, status), [])
})
