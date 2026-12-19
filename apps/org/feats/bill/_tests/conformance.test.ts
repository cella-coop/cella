// Bill's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, and each THEN its rule's
// words; and over generated states, the compiled SQL, run by Postgres,
// refuses and allows as `decide` does in TypeScript, by the same rule
// and in the same words (core db's suite); and
// its lifecycle's SQL, the CHECK on its status and its trigger's moves,
// is written as the lifecycle's, and bill.bill, as installed, judges
// every pair of statuses as it does, and is named apart with its trigger
// dropped, a refusal added or its CHECK dropped; and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance bill`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, lifecycleDisagreeing, lifecycleUnheld, seedOf, unheld, unlisted, unsaid, vary, type Installed } from '@cella/org-db'
import { evolve, rules, status, upcasters, versions, type Event, type Evolved, type Judged } from '../shared/models/index.ts'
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

test('every guard bill registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'bill'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const days = [day('2026-10-23'), today]

// States near one each command's guard lets stand.
const fitting: Judged = {
  named: 'bi-0001',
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

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// A bill in a status, each stamp as the status holds it, so that no
// CHECK but its status's refuses it, and bills in two statuses alike
// but in what a move sets.
const installed: Installed = {
  table: 'bill.bill',
  key: 'id',
  row: (s) => ({
    id: 'bi-lifecycle',
    supplier: 'Imprimerie du Parc',
    reference: 'F-LIFECYCLE',
    issued: '2026-10-01',
    due: '2026-10-31',
    label: 'Paper stock',
    category: '606',
    net: '15000',
    vat: '3000',
    total: '18000',
    status: s,
    recorded: '2026-10-02',
    recorder: sofia,
    approved: s === 'approved' || s === 'paid' ? '2026-10-03' : null,
    approver: s === 'approved' || s === 'paid' ? hugo : null,
    paid: s === 'paid' ? '2026-10-04' : null,
  }),
}

// What the installed bill.bill names apart from its lifecycle, with
// `change` made to it first, all of it rolled back after.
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

test('its CHECK and its trigger\'s moves are written as its lifecycle\'s', () => {
  assert.deepEqual(lifecycleUnheld(sql, status), [])
})

test('bill.bill, as installed, judges every pair of statuses, and one undeclared, as its lifecycle does', async () => {
  assert.deepEqual(await judged(), [])
})

test('with its trigger dropped, bill.bill lets stand the moves its lifecycle refuses, and is named', async () => {
  const named = await judged('DROP TRIGGER moves ON bill.bill')
  for (const [o, n] of [['recorded', 'paid'], ['paid', 'recorded'], ['approved', 'recorded'], ['approved', 'approved']]) {
    assert.ok(named.includes(`bill.status: ${o} to ${n} is let stand, which the lifecycle's moves refuse`), named.join('\n'))
  }
})

test('with a refusal its lifecycle has not, bill.bill refuses a move its lifecycle lets, and is named', async () => {
  const named = await judged(`
    CREATE FUNCTION bill.unpaid() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.status = 'paid' THEN RAISE EXCEPTION 'no bill is paid'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER unpaid BEFORE UPDATE ON bill.bill FOR EACH ROW EXECUTE FUNCTION bill.unpaid();`)
  assert.deepEqual(named, [`bill.status: approved to paid is refused, which the lifecycle's moves let: no bill is paid`])
})

test('with its CHECK on the status dropped, bill.bill lets an undeclared status stand, and is named', async () => {
  const named = await judged(`ALTER TABLE bill.bill DROP CONSTRAINT bill_status_check`)
  assert.equal(named[0], 'bill.status: 0 CHECKs over the status alone, not one')
  assert.ok(named.includes('bill.status: a row undeclared is let stand, which the lifecycle does not declare'), named.join('\n'))
})

// Each domain event at every version, v1 for each today, on a bill
// recorded, approved and paid.
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'recorded',
      n: 1,
      bill: 'bi-0002',
      circle: 'root',
      supplier: 'Imprimerie du Parc',
      reference: 'F-0002',
      issued: '2026-11-01',
      due: '2026-11-30',
      label: 'Paper stock',
      category: '606',
      currency: 'EUR',
      net: 15000,
      vat: 3000,
      total: 18000,
      recorded: '2026-11-01',
      recorder: sofia,
    },
  },
  { v: 1, event: { type: 'approved', n: 2, bill: 'bi-0002', day: '2026-11-02', approver: hugo } },
  { v: 1, event: { type: 'paid', n: 3, bill: 'bi-0002', day: '2026-11-03' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.bill, evolve(m.get(e.bill) ?? null, e)), new Map<string, Evolved>())
  const bills = replays({ versions, upcasters, fold }, log)
  assert.equal(bills.get('bi-0002')?.status, 'paid')
  assert.equal(bills.get('bi-0002')?.approver, hugo)
})
