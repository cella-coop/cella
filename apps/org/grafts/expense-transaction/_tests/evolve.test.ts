// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the expense and transaction
// feats and this graft, in a transaction rolled back after: the log
// folded by expense-transaction's SQL folds and replayed by its evolve
// links the same entries to the same expenses' events, row for row,
// another slice's entry linking nothing; evolve refuses, as the folds do,
// an approval keeping no posting, and an expense's event linked twice, as
// the table's keys do; replay starts from the links the founding carried.
// Run by `cella test slice expense-transaction`.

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

const charge = (expense: string) => ({ date: '2041-04-01', label: `Expense ${expense}`, lines: [
  { account: '6251', side: 'debit', cents: 150_00 }, { account: '44566', side: 'debit', cents: 30_00 }, { account: '421', side: 'credit', cents: 180_00 },
] })
const payment = (expense: string) => ({ date: '2041-04-01', label: `Reimbursement of ${expense}`, lines: [
  { account: '421', side: 'debit', cents: 180_00 }, { account: '512', side: 'credit', cents: 180_00 },
] })

// Folds each of expense-transaction's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const fn = e.op === 'expense:expense:approve' ? 'fold_approve' : e.op === 'expense:expense:reimburse' ? 'fold_reimburse' : null
    if (fn) {
      await db.query(`SELECT expense_transaction.${fn}($1)`, [{ ...e, cause: null }])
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
    entry(1, 'expense:expense:approve', { expense: 'ex-9301', amount: 180_00, entry: a, posting: charge('ex-9301') }),
    entry(2, 'expense:expense:approve', { expense: 'ex-9302', amount: 180_00, entry: b, posting: charge('ex-9302') }),
    entry(3, 'expense:expense:reimburse', { expense: 'ex-9301', amount: 180_00, entry: c, posting: payment('ex-9301') }),
    entry(4, 'expense:expense:submit', { expense: 'ex-9303' }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { entry: a, expense: 'ex-9301', event: 'charge' },
    { entry: b, expense: 'ex-9302', event: 'charge' },
    { entry: c, expense: 'ex-9301', event: 'payment' },
  ])
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses an approval keeping no posting, and an expense charged twice', () => {
  assert.throws(() => replay([entry(1, 'expense:expense:approve', { expense: 'ex-9311', entry: 'je-9311' })]), /entry 1 keeps no posting of ex-9311's charge/)
  const once = entry(1, 'expense:expense:approve', { expense: 'ex-9312', entry: 'je-9312', posting: charge('ex-9312') })
  assert.throws(() => replay([once, { ...once, n: 2, payload: { ...once.payload, entry: 'je-9313' } }]), /entry 2 links ex-9312's charge to je-9313, and je-9312 posted it already/)
})

test('replay starts from the links the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'expense_transaction.posting', rows: [{ circle, entry: 'je-9401', expense: 'ex-9401', event: 'charge' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const paid = await next()
  const logged = [founding, entry(2, 'expense:expense:reimburse', { expense: 'ex-9401', amount: 180_00, entry: paid, posting: payment('ex-9401') })]
  const state = replay(logged)
  assert.deepEqual([...state.keys()], ['je-9401', paid])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
