// Expense's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule (core db's suite). Run by
// `cella test conformance expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, statuses, type Written } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'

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

test('every guard expense registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ fn: string }>(`SELECT DISTINCT fn::text AS fn FROM cella.guard WHERE owner = 'expense'`)
  assert.deepEqual(unlisted(rows.map((r) => r.fn), guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

const days = ['2026-10-23', '2026-10-24', '2026-10-25'].map(day)
const people = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one the op's guard lets stand, each field changed now and
// then, so both ways are reached and every rule is the first to refuse
// some of them.
const states = (op: string): Written[] => {
  const [sofia, hugo] = people
  const to = op === 'expense:expense:refuse' ? 'refused' : 'approved'
  const status = { capture: 'draft', submit: 'submitted', approve: 'approved', refuse: 'refused', reimburse: 'reimbursed' }[op.split(':')[2]] as Written['status']
  const decided = op.endsWith('approve') || op.endsWith('refuse') || op.endsWith('reimburse')
  const fitting: Written = {
    id: 'ex-0001',
    member: sofia,
    day: day('2026-10-23'),
    status,
    submitted: status === 'draft' ? null : day('2026-10-24'),
    decided: decided ? day('2026-10-24') : null,
    decider: decided ? hugo : null,
    reimbursed: status === 'reimbursed' ? day('2026-10-24') : null,
    currency: 'EUR',
    total: 18000,
    paid: 'EUR',
    amount: 18000,
    to,
    actor: decided ? hugo : sofia,
    today: day('2026-10-24'),
  }
  const others: { [K in keyof Written]?: readonly Written[K][] } = {
    member: people,
    day: days,
    status: statuses,
    submitted: [null, ...days],
    decided: [null, ...days],
    decider: [null, ...people],
    reimbursed: [null, ...days],
    total: [18000, 15000],
    paid: ['EUR', 'ISK'],
    amount: [null, 18000, 15000],
    actor: [null, ...people],
  }
  const absent: Partial<Written> = { id: null, member: null, day: null, status: null, submitted: null, decided: null, decider: null, reimbursed: null, currency: null, total: null }
  return vary({ fitting, others, absent }, 400, seedOf(op))
}

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
