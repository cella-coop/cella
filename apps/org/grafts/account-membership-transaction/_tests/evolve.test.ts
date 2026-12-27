// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the account, member and
// transaction feats, account-membership, account-transaction and this
// graft, in a transaction rolled back after: the log folded by
// account-membership-transaction's SQL folds and replayed by its evolve
// makes the same subscriptions, payments in, draws, repayments and
// withdrawals, row for row, and the same commitments, another slice's
// entry making nothing; evolve refuses, as the folds and the table's keys
// do, a write keeping no posting, a member subscribed twice and a
// repayment no withdrawal drew up; replay starts from the rows the
// founding carried. Run by `cella test slice
// account-membership-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { holding, posting, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const lou = 'lou@evolved.example'
let base = ''

const commitment = (b: string) => ({ $commit: b.repeat(32) })
const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: lou, date: '2041-04-02', payload, v: versions })
// The next id is read under the counter's lock, so a sibling test file's
// post waits for this file's rollback rather than taking the number.
const next = async (k = 1) => (await db.query<{ id: string }>(`SELECT 'je-' || lpad((last + $1)::text, 4, '0') AS id FROM transaction.journal FOR UPDATE`, [k])).rows[0].id
// An entry's posting as its payload keeps it, a line naming the member
// keeping its amount as its commitment.
const posted = (lines: [string, string, number | object, string?][]) => ({
  date: '2041-04-02',
  label: 'evolved',
  lines: lines.map(([account, side, cents, person]) => ({ account, side, cents, ...(person ? { person } : {}) })),
})

// Folds each of account-membership-transaction's entries by its own
// fold, as `cella.fold_log` does.
const folds: Record<string, string> = {
  'account:capital:subscribe': 'fold_subscribe',
  'account:capital:pay': 'fold_pay',
  'account:account:draw': 'fold_draw',
  'account:capital:repay': 'fold_repay',
  'account:capital:withdraw': 'fold_withdraw',
  'account:own:withdraw': 'fold_withdraw',
}
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (folds[e.op]) {
      await db.query(`SELECT account_membership_transaction.${folds[e.op]}($1)`, [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
  await db.query(
    `INSERT INTO account.account (code, label, kind, cash) VALUES
       ('1012', 'Capital called', 'equity', false), ('1013', 'Capital', 'equity', false),
       ('4562', 'Capital owed', 'asset', false), ('4567', 'Capital to repay', 'liability', false),
       ('455', 'Current accounts', 'liability', false), ('512', 'Bank', 'asset', true)
     ON CONFLICT DO NOTHING`,
  )
  await db.query(
    `INSERT INTO account.terms (id, policy, "from", share, minimum, instalments, delay, repayments, adopted)
     VALUES ('t-2041', 't-2041', '2041-01-01', cella.amount(5000), 20, 10, 12, 3, '2041-01-01') ON CONFLICT DO NOTHING`,
  )
  await db.query(`INSERT INTO account.period (month) VALUES ('2041-04') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Lou Martin') ON CONFLICT DO NOTHING`, [lou])
  await db.query(`INSERT INTO membership.member (address, status, since, exited, exit, shares) VALUES ($1, 'exited', '2041-01-01', '2041-04-02', 'withdrew', 20)`, [lou])
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve makes the same capital, row for row', async () => {
  const [a, b, c, d, e] = [await next(1), await next(2), await next(3), await next(4), await next(5)]
  const dues = (await db.query<{ n: number; due: string }>(`SELECT r.n, to_char(r.due, 'YYYY-MM-DD') AS due FROM account.repayments('t-2041', '2041-04-02') r ORDER BY r.n`)).rows
  const repayments = dues.map((r) => ({ n: r.n, due: r.due, cents: 100_00 }))
  const log = [
    entry(1, 'account:capital:subscribe', {
      member: lou, account: '101391', parent: '1013', label: commitment('a1'), shares: 20, entry: a, currency: base, amount: 1000_00,
      posting: posted([['4562', 'debit', 1000_00], ['1012', 'credit', 1000_00]]),
    }),
    entry(2, 'account:capital:pay', {
      member: lou, amount: commitment('b2'), entry: b, currency: base,
      posting: posted([['512', 'debit', commitment('b3'), lou], ['4562', 'credit', commitment('b3'), lou], ['1012', 'debit', commitment('b3'), lou], ['101391', 'credit', commitment('b3'), lou]]),
    }),
    entry(3, 'account:account:draw', { member: lou, amount: commitment('c4'), entry: c, posting: posted([['455', 'debit', commitment('c5'), lou], ['512', 'credit', commitment('c5'), lou]]) }),
    entry(4, 'account:period:open', { month: '2041-05' }),
    entry(5, 'account:own:withdraw', {
      member: lou, entry: d, currency: base, cancelled: commitment('d6'), repayments,
      posting: posted([['101391', 'debit', commitment('d7'), lou], ['4567', 'credit', commitment('d7'), lou], ['1012', 'debit', commitment('d8'), lou], ['4562', 'credit', commitment('d8'), lou]]),
    }),
    entry(6, 'account:capital:repay', { member: lou, n: 1, amount: 100_00, entry: e, currency: base, posting: posted([['4567', 'debit', 100_00], ['512', 'credit', 100_00]]) }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log, base)
  assert.deepEqual([...state.subscriptions.values()], [
    { member: lou, account: '101391', shares: 20, entry: a, currency: base, amount: 1000_00, cancelled: { commitment: 'd6'.repeat(32), n: 5 } },
  ])
  assert.deepEqual([...state.paid.values()], [{ entry: b, member: lou, currency: base, via: 'bank', committed: { commitment: 'b2'.repeat(32), n: 2 } }])
  assert.deepEqual([...state.draws.values()], [{ entry: c, member: lou, currency: base, committed: { commitment: 'c4'.repeat(32), n: 3 } }])
  assert.deepEqual(
    [...state.repayments.values()].map((r) => [r.n, r.entry, r.paid]),
    dues.map((r) => [r.n, r.n === 1 ? e : null, r.n === 1 ? '2041-04-02' : null]),
  )
  assert.deepEqual([...state.withdrawals.values()], [{ member: lou, entry: d }])
  assert.deepEqual(holding(log[0]), { code: '101391', parent: '1013', holder: lou, label: commitment('a1') })
  assert.deepEqual(posting(log[2]), { entry: c, posting: log[2].payload.posting })
  assert.equal(posting(log[3]), null)
  assert.deepEqual(await against(db, state), [])
  const skewed = replay(log.slice(0, 2), base)
  assert.deepEqual((await against(db, skewed)).length > 0, true, 'a log evolved short of its fold differs')
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses a write keeping no posting, a member subscribed twice and a repayment no withdrawal drew up', () => {
  assert.throws(() => replay([entry(1, 'account:account:draw', { member: lou, amount: commitment('e1'), entry: 'je-9311' })], base), /entry 1 keeps no posting/)
  const once = entry(1, 'account:capital:subscribe', { member: lou, account: '101392', shares: 20, entry: 'je-9312', amount: 1000_00, posting: posted([]) })
  assert.throws(() => replay([once, { ...once, n: 2, payload: { ...once.payload, account: '101393', entry: 'je-9313' } }], base), /entry 2 subscribes lou@evolved.example, who subscribed already/)
  assert.throws(() => replay([entry(1, 'account:capital:repay', { member: lou, n: 1, entry: 'je-9314', posting: posted([]) })], base), /entry 1 pays lou@evolved.example's repayment 1, which no withdrawal drew up/)
})

test('replay starts from the rows the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = {
    tables: [
      { table: 'account_membership_transaction.subscription', rows: [{ circle, member: lou, account: '101394', shares: 20, entry: 'je-9401', currency: base, amount: 1000_00, cancelled: null }] },
      { table: 'account_membership_transaction.paid', rows: [{ circle, entry: 'je-9402', member: lou, currency: base, amount: commitment('f1'), via: 'pay' }] },
      { table: 'account_membership_transaction.repayment', rows: [{ circle, member: lou, n: 1, due: '2042-04-02', currency: base, amount: 500_00, entry: null, paid: null }] },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const repaid = await next()
  const logged = [founding, entry(2, 'account:capital:repay', { member: lou, n: 1, entry: repaid, currency: base, posting: posted([['4567', 'debit', 500_00], ['512', 'credit', 500_00]]) })]
  const state = replay(logged, base)
  assert.deepEqual([...state.repayments.values()], [{ member: lou, n: 1, due: '2042-04-02', currency: base, amount: 500_00, entry: repaid, paid: '2041-04-02' }])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
