// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the account, member, payslip and
// transaction feats, their lower grafts and this one, in a transaction
// rolled back after: the log folded by
// account-membership-payslip-transaction's SQL folds and replayed by its
// evolve makes the same plans, withholdings and payments in through pay,
// row for row, and the same commitments, another slice's entry and a
// payment keeping nothing of this graft's making nothing; evolve refuses
// an instalment withheld twice in a month; replay starts from the rows
// the founding carried. Run by `cella test slice
// account-membership-payslip-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { fields, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const lou = 'lou@evolved.example'
let base = ''

const commitment = (b: string) => ({ $commit: b.repeat(32) })
const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: lou, date, payload, v: versions })
// What a run's payment keeps of this graft's: what it withheld from the
// member and paid in through their pay, each as its commitment.
const kept = (member: string, withheld: string, paid: string) => [
  { field: fields.paid, subject: member, cents: commitment(paid) },
  { field: fields.withheld, subject: member, cents: commitment(withheld) },
]

// Folds each of account-membership-payslip-transaction's entries by its
// own fold, as `cella.fold_log` does.
const folds: Record<string, string> = { 'account:capital:spread': 'fold_spread', 'payslip:run:pay': 'fold_pay' }
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (folds[e.op]) {
      await db.query(`SELECT account_membership_payslip_transaction.${folds[e.op]}($1)`, [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve makes the same plans and withholdings, row for row', async () => {
  const log = [
    entry(1, 'account:capital:spread', '2041-04-02', { member: lou, instalments: 4, currency: base, each: commitment('a1') }),
    entry(2, 'payslip:run:pay', '2041-04-30', { month: '2041-04', entry: 'je-9601', kept: kept(lou, 'b2', 'b3') }),
    entry(3, 'account:period:open', '2041-05-01', { month: '2041-05' }),
    entry(4, 'account:capital:spread', '2041-05-02', { member: lou, instalments: 3, each: commitment('c4') }),
    entry(5, 'payslip:run:pay', '2041-05-31', { month: '2041-05', entry: 'je-9602' }),
    entry(6, 'payslip:run:pay', '2041-06-30', { month: '2041-06', entry: 'je-9603', kept: kept(lou, 'd5', 'd6') }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log, base)
  assert.deepEqual([...state.plans.values()], [
    { member: lou, instalments: 3, currency: base, since: '2041-05-02', prior: 1, each: { commitment: 'c4'.repeat(32), n: 4 } },
  ])
  assert.deepEqual([...state.withheld.values()], [
    { month: '2041-04', member: lou, currency: base, entry: 'je-9601', amount: { commitment: 'b2'.repeat(32), n: 2 } },
    { month: '2041-06', member: lou, currency: base, entry: 'je-9603', amount: { commitment: 'd5'.repeat(32), n: 6 } },
  ])
  assert.deepEqual([...state.paid.values()].map((p) => [p.entry, p.via, p.committed?.n]), [['je-9601', 'pay', 2], ['je-9603', 'pay', 6]])
  assert.deepEqual(await against(db, state), [])
  const skewed = replay(log.slice(0, 2), base)
  assert.equal((await against(db, skewed)).length > 0, true, 'a log evolved short of its fold differs')
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses an instalment withheld twice in a month', () => {
  const paid = entry(1, 'payslip:run:pay', '2041-04-30', { month: '2041-04', entry: 'je-9611', kept: kept(lou, 'e1', 'e2') })
  assert.throws(() => replay([paid, { ...paid, n: 2, payload: { ...paid.payload, entry: 'je-9612' } }], base), /entry 2 withholds lou@evolved.example's instalment of 2041-04, withheld already/)
})

test('replay starts from the rows the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = {
    tables: [
      { table: 'account_membership_payslip_transaction.plan', rows: [{ circle, member: lou, instalments: 5, currency: base, each: commitment('f1'), since: '2041-01-02', prior: 0 }] },
      { table: 'account_membership_payslip_transaction.withheld', rows: [{ circle, month: '2041-02', member: lou, currency: base, amount: commitment('f2'), entry: 'je-9621' }] },
      { table: 'account_membership_transaction.paid', rows: [{ circle, entry: 'je-9621', member: lou, currency: base, amount: commitment('f3'), via: 'pay' }] },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', '2041-03-01', { carried })
  const logged = [founding, entry(2, 'account:capital:spread', '2041-03-02', { member: lou, instalments: 2, currency: base, each: commitment('f4') })]
  const state = replay(logged, base)
  assert.deepEqual(state.plans.get(lou), { member: lou, instalments: 2, currency: base, since: '2041-03-02', prior: 1, each: { commitment: 'f4'.repeat(32), n: 2 } })
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
