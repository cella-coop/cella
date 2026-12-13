// The invoice-transaction graft's folds (`server/drivers/pg/002-folds.sql`), on a
// database holding the app's core, the invoice and transaction feats and
// this graft, in a transaction rolled back after: an invoice's issue,
// payment and void each fold the entry its payload keeps, linked as the
// event it is; a merged payment, which posted nothing, folds nothing; and
// a posting the fold cannot find, or one already there, is refused. Run
// by `cella test slice invoice-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const entry = (n: number, op: string, payload: unknown, date = '2041-02-03') => ({ n, op, actor: 'hugo@folded.example', date, cause: null, payload })
// The next id is read under the counter's lock, so a sibling test file's
// post waits for this file's rollback rather than taking the number.
const next = async () => (await db.query<{ id: string }>(`SELECT 'je-' || lpad((last + 1)::text, greatest(4, length((last + 1)::text)), '0') AS id FROM transaction.journal FOR UPDATE`)).rows[0].id

before(async () => {
  await db.connect()
  await db.query('BEGIN')
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('an issue, a payment and a void fold their entries, each linked as its event', async () => {
  const issue = await next()
  await db.query('SELECT invoice_transaction.fold_issue($1)', [
    entry(1, 'invoice:invoice:issue', { invoice: 'T-2041-0001', entry: issue, posting: { date: '2041-02-03', label: 'Invoice T-2041-0001', lines: [
      { account: '411', side: 'debit', cents: 2460_00 }, { account: '706', side: 'credit', cents: 2050_00 }, { account: '44571', side: 'credit', cents: 410_00 },
    ] } }),
  ])
  const payment = await next()
  await db.query('SELECT invoice_transaction.fold_payment($1)', [
    entry(2, 'invoice:invoice:payment', { invoice: 'T-2041-0001', payment: 990001, entry: payment, posting: { date: '2041-02-10', label: 'Payment of T-2041-0001', lines: [
      { account: '512', side: 'debit', cents: 1000_00 }, { account: '411', side: 'credit', cents: 1000_00 },
    ] } }),
  ])
  const void_ = await next()
  await db.query('SELECT invoice_transaction.fold_void($1)', [
    entry(3, 'invoice:invoice:void', { invoice: 'T-2041-0002', entry: void_, posting: { date: '2041-02-04', label: 'Credit note for T-2041-0002, voided', lines: [
      { account: '411', side: 'credit', cents: 2460_00 }, { account: '706', side: 'debit', cents: 2050_00 }, { account: '44571', side: 'debit', cents: 410_00 },
    ] } }),
  ])
  assert.deepEqual((await db.query(`SELECT p.invoice, p.event, p.payment, e.label, count(l.n)::int AS lines FROM invoice_transaction.posting p
    JOIN transaction.entry e ON e.id = p.entry JOIN transaction.line l ON l.entry = e.id GROUP BY p.invoice, p.event, p.payment, e.label ORDER BY p.invoice, p.event`)).rows, [
    { invoice: 'T-2041-0001', event: 'issue', payment: null, label: 'Invoice T-2041-0001', lines: 3 },
    { invoice: 'T-2041-0001', event: 'payment', payment: '990001', label: 'Payment of T-2041-0001', lines: 2 },
    { invoice: 'T-2041-0002', event: 'void', payment: null, label: 'Credit note for T-2041-0002, voided', lines: 3 },
  ])

  // A merged payment posted nothing, so its fold posts nothing: no entry
  // read, no row of its own, and the journal's counter untouched.
  const before_ = (await db.query('SELECT last FROM transaction.journal')).rows[0].last
  await db.query('SELECT invoice_transaction.fold_payment($1)', [entry(4, 'invoice:invoice:payment', { invoice: 'T-2041-0001', merged: true, entry: null })])
  assert.equal((await db.query('SELECT last FROM transaction.journal')).rows[0].last, before_)
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM invoice_transaction.posting WHERE invoice = 'T-2041-0001' AND event = 'payment'`)).rows[0].n, 1)

  // Issuing the same invoice a second time is a repeat the fold refuses:
  // one issue posting per invoice.
  await db.query('SAVEPOINT refused')
  const second = await next()
  await assert.rejects(db.query('SELECT invoice_transaction.fold_issue($1)', [
    entry(5, 'invoice:invoice:issue', { invoice: 'T-2041-0001', entry: second, posting: { date: '2041-02-05', label: 'Invoice T-2041-0001, again', lines: [
      { account: '411', side: 'debit', cents: 100_00 }, { account: '706', side: 'credit', cents: 100_00 },
    ] } }),
  ]), /duplicate key value violates unique constraint "posting_invoice_event_idx"/)
  await db.query('ROLLBACK TO SAVEPOINT refused')

  await db.query('SAVEPOINT refused')
  await assert.rejects(db.query('SELECT invoice_transaction.fold_void($1)', [entry(6, 'invoice:invoice:void', { invoice: 'T-2041-0003', entry: 'je-9999' })]),
    /entry 6 keeps no posting of T-2041-0003's void/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})
