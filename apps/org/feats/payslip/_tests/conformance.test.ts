// Payslip's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance payslip`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Running } from '../shared/models/index.ts'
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

test('every guard payslip registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'payslip'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const days = [day('2026-10-30'), day('2026-10-31')]

// States near one each command's guard lets stand.
const fitting: Running = { run: '2026-10', generated: null, approved: null, approver: null, paid: null, actor: hugo, today: day('2026-10-31') }
const absent = { run: null, generated: null, approved: null, approver: null, paid: null }
const near: Record<string, Parameters<typeof vary<Running>>[0]> = {
  'payslip:run:generate': { fitting: { ...fitting, generated: day('2026-10-31') }, others: { run: [null], generated: [null, ...days] }, absent },
  'payslip:run:approve': {
    fitting: { ...fitting, generated: day('2026-10-30'), approved: day('2026-10-31'), approver: hugo },
    others: { approved: [null, ...days], approver: [null, sofia, hugo], actor: [null, sofia] },
    absent,
  },
  'payslip:run:pay': { fitting: { ...fitting, approved: day('2026-10-30'), approver: hugo, paid: day('2026-10-31') }, others: { paid: [null, ...days] }, absent },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
