// Payslip's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the
// same rule and in the same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance payslip`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Evolved, type Running } from '../shared/models/index.ts'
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

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const days = [day('2026-10-30'), day('2026-10-31')]

// States near one each command's guard lets stand.
const fitting: Running = {
  month: '2026-10',
  run: '2026-10',
  generated: null,
  approved: null,
  approver: null,
  paid: null,
  actor: hugo,
  today: day('2026-10-31'),
  currencies: 'EUR',
  top: '300000',
  bottom: '200000',
  ratio: '1.60',
}
const absent = { run: null, generated: null, approved: null, approver: null, paid: null, currencies: null, top: null, bottom: null }
const named = { month: [null, '2026-09'] }
const near: Record<string, Parameters<typeof vary<Running>>[0]> = {
  'payslip:run:generate': { fitting: { ...fitting, generated: day('2026-10-31') }, others: { ...named, run: [null], generated: [null, ...days] }, absent },
  'payslip:run:approve': {
    fitting: { ...fitting, generated: day('2026-10-30'), approved: day('2026-10-31'), approver: hugo },
    others: { ...named, approved: [null, ...days], approver: [null, sofia, hugo], actor: [null, sofia] },
    absent,
  },
  'payslip:run:pay': { fitting: { ...fitting, approved: day('2026-10-30'), approver: hugo, paid: day('2026-10-31') }, others: { ...named, paid: [null, ...days] }, absent },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on a run
// generated for two members, approved, paid and one member's figures
// erased.
const gross = { $commit: 'a1'.repeat(32) }
const employee = { $commit: 'b2'.repeat(32) }
const employer = { $commit: 'c3'.repeat(32) }
const net = { $commit: 'd4'.repeat(32) }
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'generated',
      n: 1,
      month: '2026-11',
      day: '2026-11-30',
      payslips: [
        { month: '2026-11', member: sofia, currency: 'EUR', gross, employee, employer, net },
        { month: '2026-11', member: hugo, currency: 'EUR', gross, employee, employer, net },
      ],
    },
  },
  { v: 1, event: { type: 'approved', n: 2, month: '2026-11', day: '2026-12-01', approver: hugo } },
  { v: 1, event: { type: 'paid', n: 3, month: '2026-11', day: '2026-12-05' } },
  { v: 1, event: { type: 'erased', n: 4, month: '2026-11', member: sofia } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.month, evolve(m.get(e.month) ?? null, e)), new Map<string, Evolved>())
  const runs = replays({ versions, upcasters, fold }, log)
  const run = runs.get('2026-11')
  assert.equal(run?.paid, '2026-12-05')
  assert.equal(run?.payslips.find((p) => p.member === sofia)?.gross.commitment, null)
})
