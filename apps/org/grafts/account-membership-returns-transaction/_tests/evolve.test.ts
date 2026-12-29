// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the feats it joins, their lower
// grafts and this one, in a transaction rolled back after: the log folded
// by account-membership-returns-transaction's SQL fold and replayed by
// its evolve makes the same credits, row for row, and the same
// commitments, another slice's entry making nothing, and membership's
// evolve, handed `crediting`, the same shares held; evolve refuses a
// write keeping no posting and a part credited twice; replay starts from
// the credits the founding carried. Run by `cella test slice
// account-membership-returns-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as membership from '@cella/org-membership/models'
import { against } from '../server/drivers/pg/replay.ts'
import { crediting, posting, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
let base = ''

const commit = (b: string) => ({ $commit: b.repeat(64) })
const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sacha, date: '2041-03-03', payload, v: { ...versions, ...membership.versions } })
// The next id is read under the counter's lock, so a sibling test file's
// post waits for this file's rollback rather than taking the number.
const next = async (k = 1) => (await db.query<{ id: string }>(`SELECT 'je-' || lpad((last + $1)::text, 4, '0') AS id FROM transaction.journal FOR UPDATE`, [k])).rows[0].id
// A part employed in shares, as its payload keeps it.
const employed = (n: number, distribution: string, id: string, holds: number, c: string) =>
  entry(n, 'returns:part:employ', {
    distribution, member: sacha, entry: id, motion: 'm-2041-001', account: '101398', currency: base, shares: commit(c), amount: commit(String.fromCharCode(c.charCodeAt(0) + 2)), until: '2046-03-03', holds,
    posting: {
      date: '2041-03-03',
      label: `Work share ${distribution} employed in shares, 101398`,
      lines: [
        { account: '424', side: 'debit', cents: commit('a'), person: sacha },
        { account: '101398', side: 'credit', cents: commit('a'), person: sacha },
      ],
    },
  })

// Folds each employing entry by this graft's fold, as `cella.fold_log`
// does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'returns:part:employ') {
      await db.query('SELECT account_membership_returns_transaction.fold_employ($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SELECT set_config('cella.clock', '2041-03-03', true)`)
  base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
  await db.query(`INSERT INTO account.period (month) VALUES ('2041-03') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO account.account (code, label, kind) VALUES ('1013', 'Capital', 'equity'), ('424', 'Work share owed', 'liability') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Sacha')`, [sacha])
  await db.query(`INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2030-01-01', 20)`, [sacha])
  await db.query(`INSERT INTO account.account (code, label, kind, parent, holder) VALUES ('101398', 'Capital — Sacha', 'equity', '1013', $1)`, [sacha])
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve makes the same credits and shares held, row for row', async () => {
  const [a, b] = [await next(1), await next(2)]
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const founding = entry(1, 'membership-motion:scope:found', {
    carried: { tables: [{ table: 'membership.member', rows: [{ circle, address: sacha, status: 'active', since: '2030-01-01', shares: 20, invited: null, applied: null, suspended: null, reinstated: null, exited: null, exit: null }] }] },
  })
  const log = [founding, employed(2, '2039', a, 26, 'c'), entry(3, 'account:period:open', { month: '2041-04' }), employed(4, '2040', b, 30, 'd')]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log, base)
  assert.deepEqual([...state.values()], [
    { distribution: '2039', member: sacha, account: '101398', currency: base, until: '2046-03-03', entry: a, shares: { commitment: 'c'.repeat(64), n: 2 }, amount: { commitment: 'e'.repeat(64), n: 2 } },
    { distribution: '2040', member: sacha, account: '101398', currency: base, until: '2046-03-03', entry: b, shares: { commitment: 'd'.repeat(64), n: 4 }, amount: { commitment: 'f'.repeat(64), n: 4 } },
  ])
  assert.deepEqual(posting(log[1]), { entry: a, posting: log[1].payload.posting })
  assert.equal(posting(log[2]), null)
  assert.deepEqual(await against(db, state), [])
  assert.equal((await against(db, replay(log.slice(0, 2), base))).length > 0, true, 'a log evolved short of its fold differs')
  const members = membership.replay(log, (e) => {
    const c = crediting(e)
    return c ? [membership.credited(e.n, c.member, e.date, c.holds)] : []
  })
  const { rows } = await db.query<{ shares: number }>('SELECT shares FROM membership.member WHERE address = $1', [sacha])
  assert.deepEqual([members.get(sacha)?.shares, rows[0].shares], [30, 30])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses a write keeping no posting and a part credited twice', () => {
  const { posting: _, ...bare } = employed(1, '2039', 'je-9701', 26, 'c').payload
  assert.throws(() => replay([entry(1, 'returns:part:employ', bare)], base), /entry 1 keeps no posting of the member's part in 2039/)
  assert.throws(() => replay([employed(1, '2039', 'je-9702', 26, 'c'), employed(2, '2039', 'je-9703', 32, 'd')], base), /entry 2 credits sacha@evolved.example's part of 2039, credited already by je-9702/)
})

test('replay starts from the credits the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = {
    tables: [
      { table: 'account_membership_returns_transaction.credit', rows: [{ circle, distribution: '2038', member: sacha, account: '101398', shares: commit('1'), currency: base, amount: commit('2'), until: '2044-03-03', entry: 'je-9711' }] },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, employed(2, '2039', await next(), 26, 'c')]
  const state = replay(logged, base)
  assert.deepEqual(state.get(`2038 ${sacha}`)?.shares, { commitment: '1'.repeat(64), n: 1 })
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
