// The bill-transaction graft's folds (`server/drivers/pg/002-folds.sql`), on a database
// holding the app's core, the bill and transaction feats and this graft,
// in a transaction rolled back after: a bill's approval and its payment
// each fold the entry its payload keeps, linked as the event it is, and
// refuse one that keeps none. Run by `cella test slice bill-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const entry = (n: number, op: string, payload: unknown) => ({ n, op, actor: 'hugo@folded.example', date: '2041-02-04', cause: null, payload })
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

test('a bill\'s approval and payment fold their entries, each linked as its event', async () => {
  const charge = await next()
  await db.query('SELECT bill_transaction.fold_approve($1)', [
    entry(1, 'bill:bill:approve', { bill: 'bi-9901', entry: charge, posting: { date: '2041-02-04', label: 'Bill bi-9901', lines: [
      { account: '606', side: 'debit', cents: 120_00 }, { account: '44566', side: 'debit', cents: 24_00 }, { account: '401', side: 'credit', cents: 144_00 },
    ] } }),
  ])
  const payment = await next()
  await db.query('SELECT bill_transaction.fold_pay($1)', [
    entry(2, 'bill:bill:pay', { bill: 'bi-9901', entry: payment, posting: { date: '2041-02-10', label: 'Payment of bi-9901', lines: [
      { account: '401', side: 'debit', cents: 144_00 }, { account: '512', side: 'credit', cents: 144_00 },
    ] } }),
  ])
  assert.deepEqual((await db.query(`SELECT p.event, e.label, count(l.n)::int AS lines FROM bill_transaction.posting p JOIN transaction.entry e ON e.id = p.entry
    JOIN transaction.line l ON l.entry = e.id WHERE p.bill = 'bi-9901' GROUP BY p.event, e.label ORDER BY p.event`)).rows, [
    { event: 'charge', label: 'Bill bi-9901', lines: 3 },
    { event: 'payment', label: 'Payment of bi-9901', lines: 2 },
  ])

  // Posting the same event again is a repeat the fold refuses: one entry
  // per bill and event.
  await db.query('SAVEPOINT refused')
  const second = await next()
  await assert.rejects(db.query('SELECT bill_transaction.fold_approve($1)', [
    entry(3, 'bill:bill:approve', { bill: 'bi-9901', entry: second, posting: { date: '2041-02-05', label: 'Bill bi-9901, again', lines: [
      { account: '606', side: 'debit', cents: 120_00 }, { account: '401', side: 'credit', cents: 120_00 },
    ] } }),
  ]), /duplicate key value violates unique constraint "posting_bill_event_key"/)
  await db.query('ROLLBACK TO SAVEPOINT refused')

  await db.query('SAVEPOINT refused')
  await assert.rejects(db.query('SELECT bill_transaction.fold_pay($1)', [entry(4, 'bill:bill:pay', { bill: 'bi-9902', entry: 'je-9999' })]),
    /entry 4 keeps no posting of bi-9902's payment/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})
