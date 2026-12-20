// Account-membership-transaction's conformance: every guard it registers
// is one its pg driver lists, from its rules; each guard's WHENs are its
// rules, compiled, token for token and in order, but those SQL alone
// writes; and over generated states, the compiled SQL, run by Postgres,
// refuses and allows as `decide` does in TypeScript, by the same rule
// and in the same words, each guard's THENs its rules' words (core db's
// suite); and a fixture log holding each of its domain events
// at every version replays through its upcaster chain into its evolve
// (core models' `replays`). Run by `cella test conformance
// account-membership-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { rules, type Drawer, type Leaver, type Payer, type Repayee, type Subscriber } from '../shared/models/index.ts'
import { empty, evolve, upcasters, versions, type Event } from '../shared/models/evolve.ts'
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

test('every guard account-membership-transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'account-membership-transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [ines, hugo] = ['ines@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const days = [day('2026-10-23'), today, day('2026-10-25')]

// States near one each command's guard lets stand.
type Near<S extends object> = Record<string, Parameters<typeof vary<S>>[0]>

const drawing: Near<Drawer> = {
  'account:account:draw': {
    fitting: { member: ines, actor: ines, status: 'active', account: '1013001', frozen: false, allowance: 50000, drawn: 20000, amount: 5000, entry: 'en-0001', currentAccount: '455', bankAccount: '512' },
    others: { actor: [null, hugo], status: [null, 'suspended', 'exited'], account: [null], frozen: [true], allowance: [null, 20000, 10000], drawn: [50000, 60000], amount: [null] },
    absent: { status: null, account: null, frozen: null, allowance: null, drawn: null },
  },
}

const paying: Near<Payer> = {
  'account:capital:pay': {
    fitting: { subscription: ines, amount: 10000, unpaid: 0, owed: 10000, entry: 'en-0001', bankAccount: '512', calledAccount: '4562', unpaidAccount: '1012', capitalAccount: '1013001' },
    others: { amount: [null], unpaid: [-1, -10000, 5000], owed: [null, 9999] },
    absent: { subscription: null, unpaid: null },
  },
}

const repaying: Near<Repayee> = {
  'account:capital:repay': {
    fitting: { repayment: ines, paidBy: 'en-0001', entry: 'en-0001', due: days[0], today, nth: 1, paid: today, amount: 20000, first: 1, repayableAccount: '4567', bankAccount: '512' },
    others: { paidBy: [null, 'en-0002'], entry: [null], due: days, nth: [null, 2], paid: [null, days[0]] },
    absent: { repayment: null, paidBy: null, due: null, paid: null, amount: null },
  },
}

const subscribing: Near<Subscriber> = {
  'account:capital:subscribe': {
    fitting: {
      member: ines, status: 'active', shares: 4, flaw: null,
      subscription: ines, subscribed: 'en-0001', entry: 'en-0001', held: '1013001', account: '1013001',
      bought: 4, cost: 10000, due: 10000, share: 2500,
      paidCapital: '1013', calledAccount: '4562', unpaidAccount: '1012',
    },
    others: {
      status: ['invited', 'exited'], shares: [0], flaw: ['fewer shares than the terms ask'],
      subscription: [null], subscribed: ['en-0002'], entry: [null], held: ['1013002'], account: [null],
      bought: [3], cost: [null, 7500], due: [null], share: [null, 2000],
    },
    absent: { member: null, status: null, shares: null },
  },
}

const leaving = (action: string, exit: string): Leaver => ({
  member: ines, status: 'exited', exit, action, terms: 'capital-2026', withdrawal: ines, withdrawn: 'en-0001', entry: 'en-0001', unpaid: 0,
  exited: today, repayments: 4, owed: 80000, circles: 'web', circle: 'web', named: 'web',
  repayableAccount: '4567', unpaidAccount: '1012', calledAccount: '4562',
})
const left = {
  others: {
    status: ['active', 'suspended'], exit: [null, 'withdrew', 'excluded'], action: ['account:capital:withdraw', 'account:own:withdraw'],
    terms: [null], withdrawal: [null], withdrawn: ['en-0002'], entry: [null], unpaid: [null, 2500, -2500], exited: [null, days[0]],
  },
  absent: { member: null, status: null, exit: null, terms: null, unpaid: null, exited: null },
}
const withdrawing: Near<Leaver> = {
  'account:capital:withdraw': { fitting: leaving('account:capital:withdraw', 'excluded'), ...left },
  'account:own:withdraw': { fitting: leaving('account:own:withdraw', 'withdrew'), ...left },
}

const near: Record<string, Parameters<typeof vary<object>>[0]> = { ...drawing, ...paying, ...repaying, ...subscribing, ...withdrawing }

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing<object>(db, rules, g, states), [], g.fn)
  }
})

// Account-membership-transaction's fixture log: each of its domain events
// at every version, from 1 to its latest, as the log wrote it: a member
// subscribes, pays in and draws, leaves, is repaid, then erased.
const lea = 'lea@lanterne.example'
const commit = (n: number) => ({ commitment: 'ab'.repeat(32), n })
const log: Written<Event>[] = [
  { v: 1, event: { type: 'subscribed', n: 1, member: lea, account: '101309', shares: 20, entry: 'je-1', currency: 'EUR', amount: 100000 } },
  { v: 1, event: { type: 'paid', n: 2, member: lea, entry: 'je-2', currency: 'EUR', amount: commit(2) } },
  { v: 1, event: { type: 'drew', n: 3, member: lea, entry: 'je-3', currency: 'EUR', amount: commit(3) } },
  { v: 1, event: { type: 'withdrawn', n: 4, member: lea, entry: 'je-4', currency: 'EUR', cancelled: commit(4), repayments: [{ n: 1, due: '2042-11-30', cents: 40000 }] } },
  { v: 1, event: { type: 'repaid', n: 5, member: lea, repayment: 1, entry: 'je-5', date: '2042-12-01' } },
  { v: 1, event: { type: 'erased', n: 6, member: lea } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((s, e) => evolve(s, e), empty())
  const capital = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...capital.subscriptions.values()], [
    { member: lea, account: '101309', shares: 20, entry: 'je-1', currency: 'EUR', amount: 100000, cancelled: { commitment: null, n: 4 } },
  ])
  assert.deepEqual([...capital.paid.values()], [{ entry: 'je-2', member: lea, currency: 'EUR', via: 'bank', committed: { commitment: null, n: 2 } }])
  assert.deepEqual([...capital.draws.values()], [{ entry: 'je-3', member: lea, currency: 'EUR', committed: { commitment: null, n: 3 } }])
  assert.deepEqual([...capital.repayments.values()], [{ member: lea, n: 1, due: '2042-11-30', currency: 'EUR', amount: 40000, entry: 'je-5', paid: '2042-12-01' }])
  assert.deepEqual([...capital.withdrawals.values()], [{ member: lea, entry: 'je-4' }])
})
