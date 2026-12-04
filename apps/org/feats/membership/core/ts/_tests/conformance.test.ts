// Membership's conformance: every guard it registers is one its pg driver
// lists, from its rules; each guard's WHENs are its rules, compiled, token
// for token and in order, `membership.carries`' from `carrying`, a second
// guard on invite; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the same
// rule (core db's suite). Run by `cella test conformance membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { carrying, rules, type Accepting, type Carrying, type Erasing, type Linking, type Membered } from '../src/models/index.ts'
import { carries, guards } from '../src/drivers/rules.ts'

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

const others = guards.filter((g) => g !== carries)

test('every guard membership registers is listed, from rules', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'membership'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, others), [])
  assert.deepEqual(unheld(sql, carrying, [carries]), [])
})

const [ana, bo] = ['ana@lanterne.example', 'bo@lanterne.example']
const today = day('2026-10-24')
const yesterday = day('2026-10-23')
const [k1, k2] = ['a1'.repeat(32), 'b2'.repeat(32)]

// States near one each command's guard lets stand.
const member: Membered = {
  named: ana,
  actor: ana,
  address: ana,
  status: 'invited',
  since: null,
  shares: 0,
  invited: yesterday,
  applied: null,
  suspended: null,
  reinstated: null,
  exited: null,
  exit: null,
  act: 'invite',
  today,
}
const gone = { address: null, status: null, since: null, shares: null, invited: null, applied: null, suspended: null, reinstated: null, exited: null, exit: null }
type Near<S extends object> = Parameters<typeof vary<S>>[0]

const ending = {
  act: ['suspend', 'reinstate', 'exclude'],
  status: ['active', 'suspended', 'exited'],
  suspended: [null, yesterday, today],
  reinstated: [null, yesterday, today],
  exited: [null, today],
  exit: [null, 'withdrew', 'excluded'],
} as const
const ended: Near<Membered>[] = [
  { fitting: { ...member, status: 'suspended', since: yesterday, shares: 2, suspended: today, act: 'suspend' }, others: ending, absent: gone },
  { fitting: { ...member, status: 'active', since: yesterday, shares: 2, suspended: yesterday, reinstated: today, act: 'reinstate' }, others: ending, absent: gone },
  { fitting: { ...member, status: 'exited', since: yesterday, shares: 2, exited: today, exit: 'excluded', act: 'exclude' }, others: ending, absent: gone },
]

const membered: Record<string, Near<Membered>> = {
  'membership:member:invite': {
    fitting: { ...member, invited: today },
    others: { status: ['active'], invited: [null, yesterday] },
    absent: gone,
  },
  'membership:member:admit': {
    fitting: { ...member, status: 'active', since: today, shares: 2, act: 'admit' },
    others: { status: ['invited', 'suspended'], since: [null, yesterday], shares: [0] },
    absent: gone,
  },
  'membership:member:withdraw': {
    fitting: { ...member, status: 'exited', since: yesterday, shares: 2, exited: today, exit: 'withdrew', act: 'withdraw' },
    others: { named: [bo, null], actor: [null, bo], status: ['active'], exited: [null, yesterday], exit: [null, 'excluded'] },
    absent: gone,
  },
  'membership:member:apply': {
    fitting: { ...member, applied: today, act: 'apply' },
    others: { named: [bo], actor: [null, bo], status: ['active', 'exited'], applied: [null, yesterday] },
    absent: gone,
  },
}

const erasing: Near<Erasing> = {
  fitting: { named: ana, actor: ana, address: ana, status: 'exited', subject: ana, classes: 5, retained: 5 },
  others: { named: [bo], actor: [null, bo], status: ['active'], subject: [null, bo], classes: [4], retained: [6] },
  absent: { address: null, status: null },
}

const linking: Near<Linking> = {
  fitting: { named: ana, actor: bo, address: ana, status: 'invited', invitation: null, linked: ana, made: today, today },
  others: { status: ['active'], invitation: [ana], linked: [null, bo], made: [null, yesterday] },
  absent: { address: null, status: null },
}

const accepting: Near<Accepting> = {
  fitting: {
    named: ana,
    actor: ana,
    status: 'invited',
    linked: ana,
    accepted: today,
    enrolling: k1,
    key: k1,
    device: k1,
    holder: ana,
    enroller: null,
    enrolled: today,
    today,
  },
  others: {
    actor: [null, bo],
    status: [null, 'active'],
    linked: [null, bo],
    accepted: [null, yesterday],
    enrolling: [null, k2],
    device: [null, k2],
    holder: [null, bo],
    enroller: [k2],
    enrolled: [null, yesterday],
  },
}

const carried: Near<Carrying> = {
  fitting: { named: ana, actor: bo, link: k1, linked: ana, made: today, today },
  others: { link: [null], linked: [null, bo], made: [null, yesterday] },
}

const near = (fn: string, op: string): Near<object>[] =>
  fn === 'membership.ends'
    ? ended
    : fn === 'membership.erases'
      ? [erasing]
      : fn === 'membership.links'
        ? [linking]
        : fn === 'membership.accepts'
          ? [accepting]
          : fn === 'membership.carries'
            ? [carried]
            : [membered[op]]

const states = (fn: string) => (op: string) => near(fn, op).flatMap((n, i) => vary(n, 600, seedOf(op) + i))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of others) {
    assert.deepEqual(await disagreeing(db, rules, g, states(g.fn)), [], g.fn)
  }
  assert.deepEqual(await disagreeing(db, carrying, carries, states(carries.fn)), [], carries.fn)
})
