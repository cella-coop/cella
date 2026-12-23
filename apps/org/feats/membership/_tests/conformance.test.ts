// Membership's conformance: every guard it registers is one its pg driver
// lists, from its rules; each guard's WHENs are its rules, compiled, token
// for token and in order, the two on invite each by the rules it names,
// and each THEN its rule's words; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule and in the same words (core db's suite); and its lifecycle's SQL, the CHECK on its status and its
// trigger's moves, is written as the lifecycle's, and membership.member,
// as installed, judges every pair of statuses as it does, and is named
// apart with its trigger dropped, a refusal added or its CHECK dropped;
// and a fixture log holding each of its domain events at every version
// replays through its upcaster chain into its evolve (core models'
// `replays`). Run by `cella test conformance membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, lifecycleDisagreeing, lifecycleUnheld, seedOf, unheld, unlisted, unsaid, vary, type Installed } from '@cella/org-db'
import { evolve, rules, status, upcasters, versions, type Accepting, type Carrying, type Erasing, type Event, type Evolved, type Linking, type Membered } from '../shared/models/index.ts'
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

test('every guard membership registers is listed, from rules', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'membership'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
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

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states(g.fn)), [], g.fn)
  }
})

// A membership in a status, each day as the status holds it, so that no
// CHECK but its status's refuses it, and memberships in two statuses
// alike but in what a move sets. Its holder holds a device, as admitting
// someone invited asks (`membership.signs`).
const holder = 'lifecycle@lanterne.example'
const installed: Installed = {
  table: 'membership.member',
  key: 'address',
  row: (s) => ({
    address: holder,
    status: s,
    invited: '2026-10-01',
    since: s === 'invited' ? null : '2026-10-02',
    shares: s === 'invited' ? 0 : 2,
    suspended: s === 'suspended' ? '2026-10-03' : null,
    reinstated: null,
    exited: s === 'exited' ? '2026-10-04' : null,
    exit: s === 'exited' ? 'withdrew' : null,
  }),
}

// What the installed membership.member names apart from its lifecycle,
// with `change` made to it first, all of it rolled back after.
const judged = async (change?: string) => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Lifecycle')`, [holder])
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'phone', '2026-10-01')`, ['c3'.repeat(32), holder])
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

test('membership.member, as installed, judges every pair of statuses, and one undeclared, as its lifecycle does', async () => {
  assert.deepEqual(await judged(), [])
})

test('with its trigger dropped, membership.member lets stand the moves its lifecycle refuses, and is named', async () => {
  const named = await judged('DROP TRIGGER moves ON membership.member')
  for (const [o, n] of [['invited', 'suspended'], ['exited', 'active'], ['suspended', 'invited'], ['active', 'active']]) {
    assert.ok(named.includes(`member.status: ${o} to ${n} is let stand, which the lifecycle's moves refuse`), named.join('\n'))
  }
})

test('with a refusal its lifecycle has not, membership.member refuses a move its lifecycle lets, and is named', async () => {
  const named = await judged(`
    CREATE FUNCTION membership.unsuspended() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.status = 'suspended' THEN RAISE EXCEPTION 'no member is suspended'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER unsuspended BEFORE UPDATE ON membership.member FOR EACH ROW EXECUTE FUNCTION membership.unsuspended();`)
  assert.deepEqual(named, [`member.status: active to suspended is refused, which the lifecycle's moves let: no member is suspended`])
})

test('with its CHECK on the status dropped, membership.member lets an undeclared status stand, and is named', async () => {
  const named = await judged(`ALTER TABLE membership.member DROP CONSTRAINT member_status_check`)
  assert.equal(named[0], 'member.status: 0 CHECKs over the status alone, not one')
  assert.ok(named.includes('member.status: a row undeclared is let stand, which the lifecycle does not declare'), named.join('\n'))
})

// Each domain event at every version, v1 for each today, on two
// memberships: ana's invited, applied, admitted, suspended, reinstated
// and excluded, bo's invited, admitted, credited shares and withdrawn.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'invited', n: 1, member: ana, day: '2026-01-01' } },
  { v: 1, event: { type: 'applied', n: 2, member: ana, day: '2026-01-02' } },
  { v: 1, event: { type: 'admitted', n: 3, member: ana, day: '2026-01-03', shares: 3 } },
  { v: 1, event: { type: 'suspended', n: 4, member: ana, day: '2026-02-01' } },
  { v: 1, event: { type: 'reinstated', n: 5, member: ana, day: '2026-02-15' } },
  { v: 1, event: { type: 'excluded', n: 6, member: ana, day: '2026-03-01' } },
  { v: 1, event: { type: 'invited', n: 7, member: bo, day: '2026-01-01' } },
  { v: 1, event: { type: 'admitted', n: 8, member: bo, day: '2026-01-05', shares: 1 } },
  { v: 1, event: { type: 'credited', n: 9, member: bo, day: '2026-03-01', holds: 4 } },
  { v: 1, event: { type: 'withdrew', n: 10, member: bo, day: '2026-04-01' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.member, evolve(m.get(e.member) ?? null, e)), new Map<string, Evolved>())
  const members = replays({ versions, upcasters, fold }, log)
  assert.equal(members.get(ana)?.exit, 'excluded')
  assert.equal(members.get(bo)?.exit, 'withdrew')
  assert.equal(members.get(bo)?.shares, 4)
})
