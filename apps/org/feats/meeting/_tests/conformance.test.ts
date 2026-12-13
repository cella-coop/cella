// Meeting's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Settling } from '../shared/models/index.ts'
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

test('every guard meeting registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'meeting'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})


const today = day('2026-10-24')
const days = [day('2026-10-23'), today, day('2026-10-25')]

// States near one each command's guard lets stand: a meeting of today,
// held or cancelled by the write.
const fitting: Settling = { id: 'assembly-2026-10-24', status: 'held', settled: today, day: today, today }
const absent = { id: null, status: null, settled: null, day: null }
const near: Record<string, Parameters<typeof vary<Settling>>[0]> = {
  'meeting:meeting:hold': {
    fitting,
    others: { status: ['scheduled', 'cancelled'], settled: [null, days[0]], day: days },
    absent,
  },
  'meeting:meeting:cancel': {
    fitting: { ...fitting, status: 'cancelled', day: days[2] },
    others: { status: ['scheduled', 'held'], settled: [null, days[0]] },
    absent,
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
