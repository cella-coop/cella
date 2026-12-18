// Expense's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the same
// rule and in the same words (core db's suite); and its
// lifecycle's SQL, the CHECK on its status and its trigger's moves, a
// draft edited in place among them, is written as the lifecycle's, and
// expense.expense, as installed, judges every pair of statuses as it
// does, and is named apart with its trigger dropped, a refusal added or
// its CHECK dropped; and a fixture log holding each of its domain events
// at every version replays through its upcaster chain into its evolve
// (core models' `replays`). Run by `cella test conformance expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written as Logged } from '@cella/org-models'
import { disagreeing, lifecycleDisagreeing, lifecycleUnheld, seedOf, unheld, unlisted, unsaid, vary, type Installed } from '@cella/org-db'
import { evolve, rules, status, statuses, upcasters, versions, type Event, type Evolved, type Written } from '../shared/models/index.ts'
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

test('every guard expense registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'expense'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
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
    named: 'ex-0001',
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

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// An expense in a status, each stamp as the status holds it, so that no
// CHECK but its status's refuses it, and expenses in two statuses alike
// but in what a move sets.
const installed: Installed = {
  table: 'expense.expense',
  key: 'id',
  row: (s) => ({
    id: 'ex-lifecycle',
    member: people[0],
    day: '2026-10-01',
    label: 'Train to Lyon',
    category: '6251',
    net: '15000',
    vat: '3000',
    status: s,
    submitted: s === 'draft' ? null : '2026-10-02',
    decided: ['approved', 'refused', 'reimbursed'].includes(s) ? '2026-10-03' : null,
    decider: ['approved', 'refused', 'reimbursed'].includes(s) ? people[1] : null,
    reimbursed: s === 'reimbursed' ? '2026-10-04' : null,
  }),
}

// What the installed expense.expense names apart from its lifecycle,
// with `change` made to it first, all of it rolled back after.
const judged = async (change?: string) => {
  await db.query('BEGIN')
  try {
    if (change) {
      await db.query(change)
    }
    return await lifecycleDisagreeing(db, status, installed)
  } finally {
    await db.query('ROLLBACK')
  }
}

test('its CHECK and its trigger\'s moves, a draft edited in place among them, are written as its lifecycle\'s', () => {
  assert.deepEqual(lifecycleUnheld(sql, status), [])
})

test('expense.expense, as installed, judges every pair of statuses, and one undeclared, as its lifecycle does, a draft staying a draft', async () => {
  assert.deepEqual(await judged(), [])
})

test('with its trigger dropped, expense.expense lets stand the moves its lifecycle refuses, and is named', async () => {
  const named = await judged('DROP TRIGGER moves ON expense.expense')
  for (const [o, n] of [['draft', 'approved'], ['submitted', 'draft'], ['refused', 'reimbursed'], ['approved', 'approved']]) {
    assert.ok(named.includes(`expense.status: ${o} to ${n} is let stand, which the lifecycle's moves refuse`), named.join('\n'))
  }
})

test('with a refusal its lifecycle has not, of a draft edited in place or of a move, expense.expense is named', async () => {
  const named = await judged(`
    CREATE FUNCTION expense.settled() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF OLD.status = 'draft' AND NEW.status = 'draft' THEN RAISE EXCEPTION 'a draft is never edited'; END IF;
      IF NEW.status = 'reimbursed' THEN RAISE EXCEPTION 'no expense is reimbursed'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER settled BEFORE UPDATE ON expense.expense FOR EACH ROW EXECUTE FUNCTION expense.settled();`)
  assert.deepEqual(named, [
    `expense.status: draft to draft is refused, which the lifecycle's moves let: a draft is never edited`,
    `expense.status: approved to reimbursed is refused, which the lifecycle's moves let: no expense is reimbursed`,
  ])
})

test('with its CHECK on the status dropped, expense.expense lets an undeclared status stand, and is named', async () => {
  const named = await judged(`ALTER TABLE expense.expense DROP CONSTRAINT expense_status_check`)
  assert.equal(named[0], 'expense.status: 0 CHECKs over the status alone, not one')
  assert.ok(named.includes('expense.status: a row undeclared is let stand, which the lifecycle does not declare'), named.join('\n'))
})

// Each domain event at every version, v1 for each today, on two
// expenses: one captured, submitted, approved and reimbursed, one
// captured, submitted, refused and erased.
const [claimant, decider] = people
const label = { $commit: 'a1'.repeat(32) }
const receipt = { $commit: 'c3'.repeat(32) }
const log: Logged<Event>[] = [
  {
    v: 1,
    event: {
      type: 'captured',
      n: 1,
      expense: 'ex-0001',
      circle: 'root',
      member: claimant,
      day: '2026-10-23',
      category: '6251',
      currency: 'EUR',
      net: 15000,
      vat: 3000,
      amount: 18000,
      label,
      receipt: null,
    },
  },
  { v: 1, event: { type: 'submitted', expense: 'ex-0001', day: '2026-10-24' } },
  { v: 1, event: { type: 'approved', expense: 'ex-0001', day: '2026-10-25', decider } },
  { v: 1, event: { type: 'reimbursed', expense: 'ex-0001', day: '2026-10-26' } },
  {
    v: 1,
    event: {
      type: 'captured',
      n: 5,
      expense: 'ex-0002',
      circle: 'root',
      member: decider,
      day: '2026-10-23',
      category: '606',
      currency: 'EUR',
      net: 5000,
      vat: 1000,
      amount: 6000,
      label,
      receipt,
    },
  },
  { v: 1, event: { type: 'submitted', expense: 'ex-0002', day: '2026-10-24' } },
  { v: 1, event: { type: 'refused', expense: 'ex-0002', day: '2026-10-25', decider: claimant } },
  { v: 1, event: { type: 'erased', expense: 'ex-0002' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.expense, evolve(m.get(e.expense) ?? null, e)), new Map<string, Evolved>())
  const expenses = replays({ versions, upcasters, fold }, log)
  assert.equal(expenses.get('ex-0001')?.status, 'reimbursed')
  assert.equal(expenses.get('ex-0002')?.label.commitment, null)
})
