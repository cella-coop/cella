// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by membership's SQL folds and
// replayed by its evolve gives the same memberships, row for row; evolve
// moves a membership by its lifecycle's step, refusing a move from a
// status not its as the trigger refuses it, leaves alone one a settled
// write could not have moved, as its fold does, and refuses an
// invitation of someone there and an event on someone not; a credit a
// graft hands it sets what a member holds only while they are active, as
// `membership.active` reads it; replay starts from the memberships the
// founding carried. Run by
// `cella test slice membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { credited, evolve, replay, versions, type Entry, type Evolved } from '../shared/models/index.ts'

const db = new pg.Client()
const [ana, bo, cy, dan] = ['ana@evolved.example', 'bo@evolved.example', 'cy@evolved.example', 'dan@evolved.example']
const members = [ana, bo, cy, dan]
const keys = ['d1', 'd2', 'd3', 'd4'].map((k) => k.repeat(32))

const entry = (n: number, verb: string, member: string, date: string, payload: Record<string, unknown> = {}): Entry => ({
  n,
  op: `membership:member:${verb}`,
  actor: ana,
  date,
  payload: { member, ...payload },
  v: versions,
})

// The fixture log: two invited and admitted, one applying and one invited
// then applying; one admitted twice, the second changing nothing; one
// suspended, reinstated twice, the second changing nothing, suspended
// again and excluded; one admitted and withdrawing twice, the second
// changing nothing; one left invited, having applied.
const log = (): Entry[] => [
  entry(1, 'invite', ana, '2041-02-01'),
  entry(2, 'invite', bo, '2041-02-01'),
  entry(3, 'apply', cy, '2041-02-02'),
  entry(4, 'invite', dan, '2041-02-02'),
  entry(5, 'apply', dan, '2041-02-03'),
  entry(6, 'admit', ana, '2041-02-05', { shares: 2, motion: 'm-2041-001' }),
  entry(7, 'admit', bo, '2041-02-05', { shares: 1, motion: 'm-2041-002' }),
  entry(8, 'admit', ana, '2041-02-06', { shares: 3, motion: 'm-2041-003' }),
  entry(9, 'suspend', bo, '2041-02-07', { motion: 'm-2041-004' }),
  entry(10, 'reinstate', bo, '2041-02-08', { motion: 'm-2041-005' }),
  entry(11, 'reinstate', bo, '2041-02-09', { motion: 'm-2041-006' }),
  entry(12, 'suspend', bo, '2041-02-10', { motion: 'm-2041-007' }),
  entry(13, 'exclude', bo, '2041-02-11', { motion: 'm-2041-008' }),
  entry(14, 'admit', dan, '2041-02-12', { shares: 1, motion: 'm-2041-009' }),
  entry(15, 'withdraw', dan, '2041-02-13'),
  entry(16, 'withdraw', dan, '2041-02-14'),
]

// Folds each entry by membership's own fold, as `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const verb = e.op.split(':')[2]
    const fn = ['suspend', 'reinstate', 'exclude', 'withdraw'].includes(verb) ? 'ending' : verb
    await db.query(`SELECT membership.fold_${fn}($1)`, [{ ...e, cause: null }])
  }
}

// The memberships as `membership.member` holds them, as evolve makes them.
async function folded(): Promise<Evolved[]> {
  const { rows } = await db.query<Evolved>(
    `SELECT address, status, since::text, shares, invited::text, applied::text, suspended::text, reinstated::text, exited::text, exit
     FROM membership.member WHERE address = ANY($1) ORDER BY address`,
    [members],
  )
  return rows
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  // Each holds a device, as admitting someone invited asks.
  for (const [i, m] of members.entries()) {
    await db.query(`INSERT INTO person.person (address, name) VALUES ($1, $1)`, [m])
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'phone', '2041-02-01')`, [keys[i], m])
  }
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same memberships, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), members)
  assert.deepEqual(
    members.map((m) => [state.get(m)?.status, state.get(m)?.since, state.get(m)?.shares, state.get(m)?.exit]),
    [['active', '2041-02-05', 2, null], ['exited', '2041-02-05', 1, 'excluded'], ['invited', null, 0, null], ['exited', '2041-02-12', 1, 'withdrew']],
  )
  assert.deepEqual(await folded(), members.map((m) => state.get(m)))
})

test('evolve moves a membership by its lifecycle\'s step, refusing a move from a status not its, as the trigger refuses it', async () => {
  assert.throws(() => replay([...log(), entry(17, 'suspend', cy, '2041-02-15')]), /membership:member:suspend: the member is invited, not active/)
  assert.throws(() => replay([...log(), entry(17, 'withdraw', cy, '2041-02-15')]), /membership:member:withdraw: the member is invited, not active or suspended/)
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold([entry(17, 'suspend', cy, '2041-02-15')]), /the member is invited, and cannot become suspended/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('evolve refuses an invitation of someone there, and an event on someone not', () => {
  assert.throws(() => replay([entry(1, 'invite', ana, '2041-02-01'), entry(2, 'invite', ana, '2041-02-02')]), /entry 2 invites ana@evolved.example, who is there already/)
  assert.throws(() => evolve(null, { type: 'admitted', n: 9, member: bo, day: '2041-02-03', shares: 1 }), /entry 9 has bo@evolved.example admitted, whom no invitation made/)
})

test('replay starts from the memberships the founding carried', () => {
  const row = {
    circle: 'assembly', address: ana, status: 'active', since: '2041-01-10', shares: 4, invited: '2041-01-05', applied: null,
    suspended: null, reinstated: null, exited: null, exit: null,
  }
  const founding: Entry = {
    n: 1, op: 'membership-motion:scope:found', actor: ana, date: '2041-02-01',
    payload: { carried: { tables: [{ table: 'membership.member', rows: [row] }] } }, v: versions,
  }
  const state = replay([founding, entry(2, 'suspend', ana, '2041-02-07')])
  const { circle: _, ...held } = row
  assert.deepEqual(state.get(ana), { ...held, status: 'suspended', suspended: '2041-02-07' })
})

test('a credit a graft hands it sets what the member holds only on a day membership.active finds them active', async () => {
  const state = replay(log())
  const days = ['2041-02-04', '2041-02-05', '2041-02-07', '2041-02-08', '2041-02-10', '2041-02-11', '2041-02-12', '2041-02-13', '2041-02-14']
  for (const m of members) {
    for (const d of days) {
      const { rows } = await db.query<{ active: boolean }>('SELECT membership.active($1, $2::date) AS active', [m, d])
      const after = evolve(state.get(m) ?? null, credited(99, m, d, 7))
      assert.equal(after.shares === 7, rows[0].active, `${m} on ${d}`)
    }
  }
  const handed = replay([...log(), entry(17, 'admit', cy, '2041-02-15', { shares: 1, motion: 'm-2041-010' })], (e) => (e.n === 17 ? [credited(e.n, ana, e.date, 5)] : []))
  assert.equal(handed.get(ana)?.shares, 5)
})
