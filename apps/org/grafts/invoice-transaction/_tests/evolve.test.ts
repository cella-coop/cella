// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the invoice and transaction
// feats and this graft, in a transaction rolled back after: the log
// folded by invoice-transaction's SQL folds and replayed by its evolve
// links the same entries to the same invoices' events, row for row, a
// merged payment and another slice's entry linking nothing; evolve
// refuses, as the folds do, a void keeping no posting, and an invoice
// issued twice, as the table's keys do; replay starts from the links the
// founding carried. Run by `cella test slice invoice-transaction`.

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

const issue = (invoice: string) => ({ date: '2041-04-01', label: `Invoice ${invoice}`, lines: [
  { account: '411', side: 'debit', cents: 2460_00 }, { account: '706', side: 'credit', cents: 2050_00 }, { account: '44571', side: 'credit', cents: 410_00 },
] })
const payment = (invoice: string) => ({ date: '2041-04-01', label: `Payment of ${invoice}`, lines: [
  { account: '512', side: 'debit', cents: 1000_00 }, { account: '411', side: 'credit', cents: 1000_00 },
] })
const voiding = (invoice: string) => ({ date: '2041-04-01', label: `Credit note for ${invoice}, voided`, lines: [
  { account: '411', side: 'credit', cents: 2460_00 }, { account: '706', side: 'debit', cents: 2050_00 }, { account: '44571', side: 'debit', cents: 410_00 },
] })

const folds: Record<string, string> = { 'invoice:invoice:issue': 'fold_issue', 'invoice:invoice:payment': 'fold_payment', 'invoice:invoice:void': 'fold_void' }

// Folds each of invoice-transaction's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const fn = folds[e.op]
    if (fn) {
      await db.query(`SELECT invoice_transaction.${fn}($1)`, [{ ...e, cause: null }])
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
    entry(1, 'invoice:invoice:issue', { invoice: 'T-2041-9301', entry: a, posting: issue('T-2041-9301') }),
    entry(2, 'invoice:invoice:payment', { invoice: 'T-2041-9301', payment: 990301, entry: b, posting: payment('T-2041-9301') }),
    entry(3, 'invoice:invoice:payment', { invoice: 'T-2041-9301', merged: true, entry: null }),
    entry(4, 'invoice:invoice:void', { invoice: 'T-2041-9302', entry: c, posting: voiding('T-2041-9302') }),
    entry(5, 'invoice:invoice:draft', { invoice: 'T-2041-9303' }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { entry: a, invoice: 'T-2041-9301', event: 'issue', payment: null },
    { entry: b, invoice: 'T-2041-9301', event: 'payment', payment: 990301 },
    { entry: c, invoice: 'T-2041-9302', event: 'void', payment: null },
  ])
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses a void keeping no posting, and an invoice issued twice', () => {
  assert.throws(() => replay([entry(1, 'invoice:invoice:void', { invoice: 'T-2041-9311', entry: 'je-9311' })]), /entry 1 keeps no posting of T-2041-9311's void/)
  const once = entry(1, 'invoice:invoice:issue', { invoice: 'T-2041-9312', entry: 'je-9312', posting: issue('T-2041-9312') })
  assert.throws(() => replay([once, { ...once, n: 2, payload: { ...once.payload, entry: 'je-9313' } }]), /entry 2 links T-2041-9312's issue to je-9313, and je-9312 posted it already/)
})

test('replay starts from the links the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'invoice_transaction.posting', rows: [{ circle, entry: 'je-9401', invoice: 'T-2041-9401', event: 'issue', payment: null }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const paid = await next()
  const logged = [founding, entry(2, 'invoice:invoice:payment', { invoice: 'T-2041-9401', payment: 990401, entry: paid, posting: payment('T-2041-9401') })]
  const state = replay(logged)
  assert.deepEqual([...state.keys()], ['je-9401', paid])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
