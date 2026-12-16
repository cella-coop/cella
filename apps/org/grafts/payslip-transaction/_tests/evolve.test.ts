// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the payslip and transaction feats
// and this graft, in a transaction rolled back after: the log folded by
// payslip-transaction's SQL folds and replayed by its evolve links the same
// entries to the same runs' events, row for row, another slice's entry
// linking nothing; evolve refuses, as the folds do, an approval keeping
// no posting, and a run's event linked twice, as the table's keys do;
// replay starts from the links the founding carried. Run by `cella test
// slice payslip-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'hugo@evolved.example', date: '2041-04-01', payload, v: versions })
// The next id is read under the counter's lock, so a sibling test file's
// post waits for this file's rollback rather than taking the number.
const next = async (k = 1) => (await db.query<{ id: string }>(`SELECT 'je-' || lpad((last + $1)::text, 4, '0') AS id FROM transaction.journal FOR UPDATE`, [k])).rows[0].id

const accrual = (month: string) => ({ date: '2041-04-30', label: `Payroll, ${month}`, lines: [
  { account: '641', side: 'debit', cents: 3000_00 }, { account: '421', side: 'credit', cents: 3000_00 },
] })
const payment = (month: string) => ({ date: '2041-05-03', label: `Payroll paid, ${month}`, lines: [
  { account: '421', side: 'debit', cents: 3000_00 }, { account: '512', side: 'credit', cents: 3000_00 },
] })

// Folds each of payslip-transaction's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const fn = e.op === 'payslip:run:approve' ? 'fold_approve' : e.op === 'payslip:run:pay' ? 'fold_pay' : null
    if (fn) {
      await db.query(`SELECT payslip_transaction.${fn}($1)`, [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve links the same entries, row for row', async () => {
  const [a, b, c] = [await next(1), await next(2), await next(3)]
  const log = [
    entry(1, 'payslip:run:approve', { month: '2041-04', entry: a, posting: accrual('2041-04') }),
    entry(2, 'payslip:run:approve', { month: '2041-05', entry: b, posting: accrual('2041-05') }),
    entry(3, 'payslip:run:pay', { month: '2041-04', entry: c, posting: payment('2041-04') }),
    entry(4, 'payslip:run:prepare', { month: '2041-06' }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { entry: a, month: '2041-04', event: 'accrual' },
    { entry: b, month: '2041-05', event: 'accrual' },
    { entry: c, month: '2041-04', event: 'payment' },
  ])
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses an approval keeping no posting, and a run accrued twice', () => {
  assert.throws(() => replay([entry(1, 'payslip:run:approve', { month: '2041-07', entry: 'je-9311' })]), /entry 1 keeps no posting of 2041-07's accrual/)
  const once = entry(1, 'payslip:run:approve', { month: '2041-08', entry: 'je-9312', posting: accrual('2041-08') })
  assert.throws(() => replay([once, { ...once, n: 2, payload: { ...once.payload, entry: 'je-9313' } }]), /entry 2 links 2041-08's accrual to je-9313, and je-9312 posted it already/)
})

test('replay starts from the links the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'payslip_transaction.posting', rows: [{ circle, entry: 'je-9401', month: '2041-09', event: 'accrual' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const paid = await next()
  const logged = [founding, entry(2, 'payslip:run:pay', { month: '2041-09', entry: paid, posting: payment('2041-09') })]
  const state = replay(logged)
  assert.deepEqual([...state.keys()], ['je-9401', paid])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
