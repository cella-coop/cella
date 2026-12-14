// Account-membership-transaction's conformance: every guard it registers
// is one its pg driver lists, from its rules; each guard's WHENs are its
// rules, compiled, token for token and in order, but those SQL alone
// writes; and over generated states, the compiled SQL, run by Postgres,
// refuses and allows as `decide` does in TypeScript, by the same rule
// (core db's suite). Run by `cella test conformance
// account-membership-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Drawer, type Leaver, type Payer, type Repayee, type Subscriber } from '../shared/models/index.ts'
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

const [ines, hugo] = ['ines@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const days = [day('2026-10-23'), today, day('2026-10-25')]

// States near one each command's guard lets stand.
type Near<S extends object> = Record<string, Parameters<typeof vary<S>>[0]>

const drawing: Near<Drawer> = {
  'account:account:draw': {
    fitting: { member: ines, actor: ines, status: 'active', account: '1013001', frozen: false, allowance: 50000, drawn: 20000, amount: 5000 },
    others: { actor: [null, hugo], status: [null, 'suspended', 'exited'], account: [null], frozen: [true], allowance: [null, 20000, 10000], drawn: [50000, 60000], amount: [null] },
    absent: { status: null, account: null, frozen: null, allowance: null, drawn: null },
  },
}

const paying: Near<Payer> = {
  'account:capital:pay': {
    fitting: { subscription: ines, amount: 10000, unpaid: 0 },
    others: { amount: [null], unpaid: [-1, -10000, 5000] },
    absent: { subscription: null, unpaid: null },
  },
}

const repaying: Near<Repayee> = {
  'account:capital:repay': {
    fitting: { repayment: ines, paidBy: 'en-0001', entry: 'en-0001', due: days[0], today },
    others: { paidBy: [null, 'en-0002'], entry: [null], due: days },
    absent: { repayment: null, paidBy: null, due: null },
  },
}

const subscribing: Near<Subscriber> = {
  'account:capital:subscribe': {
    fitting: {
      member: ines, status: 'active', shares: 4, flaw: null,
      subscription: ines, subscribed: 'en-0001', entry: 'en-0001', held: '1013001', account: '1013001',
      bought: 4, cost: 10000, due: 10000,
    },
    others: {
      status: ['invited', 'exited'], shares: [0], flaw: ['fewer shares than the terms ask'],
      subscription: [null], subscribed: ['en-0002'], entry: [null], held: ['1013002'], account: [null],
      bought: [3], cost: [null, 7500], due: [null],
    },
    absent: { member: null, status: null, shares: null },
  },
}

const leaving = (action: string, exit: string): Leaver => ({
  member: ines, status: 'exited', exit, action, terms: 'capital-2026', withdrawal: ines, withdrawn: 'en-0001', entry: 'en-0001', unpaid: 0,
})
const left = {
  others: {
    status: ['active', 'suspended'], exit: [null, 'withdrew', 'excluded'], action: ['account:capital:withdraw', 'account:own:withdraw'],
    terms: [null], withdrawal: [null], withdrawn: ['en-0002'], entry: [null], unpaid: [null, 2500, -2500],
  },
  absent: { member: null, status: null, exit: null, terms: null, unpaid: null },
}
const withdrawing: Near<Leaver> = {
  'account:capital:withdraw': { fitting: leaving('account:capital:withdraw', 'excluded'), ...left },
  'account:own:withdraw': { fitting: leaving('account:own:withdraw', 'withdrew'), ...left },
}

const near: Record<string, Parameters<typeof vary<object>>[0]> = { ...drawing, ...paying, ...repaying, ...subscribing, ...withdrawing }

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing<object>(db, rules, g, states), [], g.fn)
  }
})
