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
// (core models' `replays`); and over generated states, each verdict's
// check before showing, the dry run the notary judges, answers as the
// notary does when the write is made, refusals and passes alike, in the
// same reason and fix (architecture/code.md, "Immediate intent"). Run by
// `cella test conformance expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written as Logged } from '@cella/org-models'
import { disagreeing, holding, lending, lent, lifecycleDisagreeing, lifecycleUnheld, seedOf, unheld, unlisted, unsaid, vary, type Called, type Db, type Deps, type Installed } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { evolve, rules, status, statuses, upcasters, versions, type Act, type Acted, type Event, type Evolved, type Written } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'
import { approve, refuse, reimburse } from '../server/handlers/expense.ts'
import { postgres } from '../server/drivers/pg/expenses.ts'
import type { Open } from '../server/ports/index.ts'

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
  const status = { capture: 'draft', update: 'draft', submit: 'submitted', approve: 'approved', refuse: 'refused', reimburse: 'reimbursed' }[op.split(':')[2]] as Written['status']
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

// Each domain event at every version, on three expenses: one captured at
// v1, submitted, approved and reimbursed, one captured at v1, submitted,
// refused and erased, and a Quebec one captured at v2, its QST a levy of
// its own beside the GST, and edited at v2, its QST kept apart.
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
  {
    v: 1,
    event: {
      type: 'updated',
      n: 2,
      expense: 'ex-0001',
      circle: 'root',
      member: claimant,
      day: '2026-10-22',
      category: '6256',
      currency: 'EUR',
      net: 16000,
      vat: 3200,
      amount: 19200,
      label,
      receipt,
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
  {
    v: 2,
    event: {
      type: 'captured',
      n: 9,
      expense: 'ex-0003',
      circle: 'root',
      member: claimant,
      day: '2026-10-27',
      category: '6200',
      currency: 'CAD',
      net: 10000,
      vat: 500,
      levies: [{ levy: 'qst', cents: 998 }],
      amount: 11498,
      label,
      receipt: null,
    },
  },
  {
    v: 2,
    event: {
      type: 'updated',
      n: 10,
      expense: 'ex-0003',
      circle: 'root',
      member: claimant,
      day: '2026-10-27',
      category: '6200',
      currency: 'CAD',
      net: 12000,
      vat: 600,
      levies: [{ levy: 'qst', cents: 1197 }],
      amount: 13797,
      label,
      receipt,
    },
  },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.expense, evolve(m.get(e.expense) ?? null, e)), new Map<string, Evolved>())
  const expenses = replays({ versions, upcasters, fold }, log)
  assert.equal(expenses.get('ex-0001')?.status, 'reimbursed')
  assert.deepEqual([expenses.get('ex-0001')?.category, expenses.get('ex-0001')?.net, expenses.get('ex-0001')?.receipt?.commitment], ['6256', 16000, receipt.$commit], 'its edit stands')
  assert.equal(expenses.get('ex-0002')?.label.commitment, null)
  assert.equal(expenses.get('ex-0001')?.levies, null, 'a claim at v1 names no levy')
  assert.deepEqual(expenses.get('ex-0003')?.levies, [{ levy: 'qst', cents: 1197 }], 'a claim and its edit at v2 keep its QST apart')
})

// Each verdict's check before showing, over generated states: an expense
// in each status, claimed by one member, judged as its claimant, as an
// approver of each limit, above its amount, below it or none, holding
// every power of the slice in the root, and as a member holding only the
// claim, with expense not yet enabled in the root and then enabled. In
// each, approve, refuse and reimburse are made first as the page's dry
// run the notary judges (`dry` with `judged`), then signed and submitted
// on an expense alike, and the two answer alike: applied by both, or
// refused by both with the same reason and fix (architecture/code.md,
// "Immediate intent").
const scope = 'verdicts.example'
const amount = 180_00
const owner = 'owner@verdicts.example'
const claimer = 'claimer@verdicts.example'
// An approver per limit on approve-expense and reimburse-expense.
const judges: [string, number | null][] = [
  ['judge@verdicts.example', null],
  ['above@verdicts.example', amount + 1],
  ['below@verdicts.example', amount - 1],
]
const members = [owner, claimer, ...judges.map(([who]) => who)]
const lend = lending({ connect: async () => ({ query: ((text: string, values?: unknown[]) => db.query(text, values)) as Db['query'], release: () => {} }) }, 'cella_app')
const as = (actor: string): Deps => ({ db: lent((fn) => lend(actor, fn)).db, borrow: holding(db), actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const dry = async (actor: string): Promise<Deps> => ({ ...as(actor), sign: () => Promise.reject(new Error('a dry run signs nothing')), dry: { device: (await fixture(actor, 'laptop')).key, judged: true } })
const verdicts: [string, (items: readonly Act[], deps: Deps, open: Open) => Promise<Called<Acted>>][] = [
  ['approve', approve],
  ['refuse', refuse],
  ['reimburse', reimburse],
]
const decidedIn = ['approved', 'refused', 'reimbursed']

// An expense of `owner`'s in status `s` in the root, each stamp as the
// status holds it.
const claimed = async (root: string, s: string) =>
  (
    await db.query<{ id: string }>(
      `INSERT INTO expense.expense (circle, member, day, label, category, net, vat, status, submitted, decided, decider, reimbursed)
       VALUES ($1, $2, '2026-10-20', 'Train to Clairval', '6251', cella.amount(15000), cella.amount(3000), $3, $4, $5, $6, $7) RETURNING id`,
      [root, owner, s, s === 'draft' ? null : '2026-10-21', decidedIn.includes(s) ? '2026-10-22' : null, decidedIn.includes(s) ? judges[0][0] : null, s === 'reimbursed' ? '2026-10-23' : null],
    )
  ).rows[0].id

// What a call of one answers, but its entry: how many applied, and each
// refusal's reason and fix, the expense it names as any.
const anyExpense = (s: string | null) => s?.replace(/ex-\d+/g, 'ex-*') ?? null
const answered = ({ applied, refused }: Called<Acted>) => ({ applied: applied.length, refused: refused.map(({ reason, fix }) => ({ reason: anyExpense(reason), fix: anyExpense(fix) })) })

test('over generated states, each verdict\'s check before showing answers as the notary does when it is made, refusals and passes alike, in the same words', async () => {
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) SELECT unnest($1::text[]), 'Verdicts'`, [members])
  for (const who of members) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  const grant = async (role: string, holders: string[], powers: string[], limit: number | null) => {
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ($1, $2, $1)`, [role, root])
    for (const power of powers) {
      await db.query(
        `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", "limit") VALUES ($1, $2, $3, $4, '2025-01-01', cella.amount($5::bigint))`,
        [role, root, power, `m-${role}/${power}`, power === 'claim-expense' ? null : limit],
      )
    }
    for (const holder of holders) {
      await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, $3)`, [root, holder, role])
    }
  }
  await grant('verdicts-claimer', [claimer], ['claim-expense'], null)
  for (const [n, [who, limit]] of judges.entries()) {
    await grant(`verdicts-staff-${n}`, n === 0 ? [who, owner] : [who], ['claim-expense', 'approve-expense', 'reimburse-expense'], limit)
  }
  const reached = { applied: 0, refused: new Set<string>() }
  for (const enabled of [false, true]) {
    if (enabled) {
      await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'expense')`, [root])
    }
    for (const s of statuses) {
      for (const actor of members) {
        for (const [verb, command] of verdicts) {
          const foreseen = answered(await command([{ expense: await claimed(root, s) }], await dry(actor), postgres))
          const made = answered(await command([{ expense: await claimed(root, s) }], as(actor), postgres))
          assert.deepEqual(foreseen, made, `${verb} on a ${s} expense as ${actor.split('@')[0]}, expense ${enabled ? 'enabled' : 'not enabled'}`)
          reached.applied += made.applied
          made.refused.forEach((r) => reached.refused.add(r.reason ?? ''))
        }
      }
    }
  }
  // Both ways are reached: some made, and some refused by each kind of
  // guard, the lifecycle's, the claimant's own, the power's, its limit's
  // and the feature's.
  assert.ok(reached.applied > 0, 'some verdicts apply')
  assert.ok(reached.refused.size >= 5, [...reached.refused].join('\n'))
})
