// The bill feat's folds (`server/drivers/pg/005-folds.sql`), on a database holding
// the app's core and this feat, in a transaction rolled back after: a
// record makes the bill under the id its entry names, with its lines and
// amounts as the entry keeps them, and one that merged adds nothing; an
// approval and a payment move it along its lifecycle on their entries'
// days, and refuse a move repeated or out of order. Run by `cella test
// slice bill`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const julien = 'julien@folded.example'
const camille = 'camille@folded.example'
const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
const fold = (fn: string, n: number, op: string, payload: unknown, actor = julien, date = '2041-02-03') =>
  db.query(`SELECT bill.${fn}($1)`, [{ n, op, actor, date, cause: null, payload }])

let circle = ''
// A recorded bill as its fold keeps it: the supplier, reference, days,
// label, category, amounts and lines, priced as the handler keeps them.
const recorded = (bill: string, reference: string) => ({
  bill, circle, merged: false, supplier: 'Imprimerie du Parc', reference, issued: '2041-02-03', due: '2041-03-05',
  label: 'Paper stock', category: '606', net: 1200_00, vat: 240_00, total: 1440_00,
  priced: [{ n: 1, description: 'Paper, forty reams', quantity: '40.000', unit_price: 30_00, amount: 1200_00, vat_rate: '20.00' }],
})

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  circle = (await one<{ c: string }>('SELECT circle.assembly() AS c')).c
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a record makes the bill under its id, its lines and amounts as its entry keeps them, and a merged one adds nothing', async () => {
  await fold('fold_record', 1, 'bill:bill:record', recorded('bi-9901', 'FA-9901'))
  assert.deepEqual(await one(`SELECT supplier, reference, to_char(issued, 'YYYY-MM-DD') AS issued, to_char(due, 'YYYY-MM-DD') AS due, label, category,
                                     cella.minor(net) AS net, cella.minor(vat) AS vat, cella.minor(total) AS total,
                                     to_char(recorded, 'YYYY-MM-DD') AS recorded, recorder, status
                              FROM bill.bill WHERE id = 'bi-9901'`), {
    supplier: 'Imprimerie du Parc', reference: 'FA-9901', issued: '2041-02-03', due: '2041-03-05', label: 'Paper stock', category: '606',
    net: '120000', vat: '24000', total: '144000', recorded: '2041-02-03', recorder: julien, status: 'recorded',
  })
  assert.deepEqual((await db.query(`SELECT n, description, quantity::text, cella.minor(unit_price) AS unit_price, cella.minor(amount) AS amount, bill.percent(vat_rate)::text AS vat_rate
                                     FROM bill.line WHERE bill = 'bi-9901' ORDER BY n`)).rows, [
    { n: 1, description: 'Paper, forty reams', quantity: '40.000', unit_price: '3000', amount: '120000', vat_rate: '20.00' },
  ])

  // A merge names the bill already recorded and keeps none of its own: no
  // second row, no second line.
  await fold('fold_record', 2, 'bill:bill:record', { bill: 'bi-9901', merged: true })
  assert.equal((await one<{ n: string }>(`SELECT count(*) AS n FROM bill.bill WHERE id = 'bi-9901'`)).n, '1')
  assert.equal((await one<{ n: string }>(`SELECT count(*) AS n FROM bill.line WHERE bill = 'bi-9901'`)).n, '1')

  // Recording the same bill again, not merged, is a repeat the fold
  // refuses: the id it keeps is already bi-9901's.
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold('fold_record', 3, 'bill:bill:record', recorded('bi-9901', 'FA-9903')), /duplicate key value violates unique constraint "bill_pkey"/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('an approval and a payment move the bill on their entries\' days, and refuse a move repeated or out of order', async () => {
  await fold('fold_approve', 4, 'bill:bill:approve', { bill: 'bi-9901' }, camille, '2041-02-04')
  assert.deepEqual(await one(`SELECT status, to_char(approved, 'YYYY-MM-DD') AS approved, approver FROM bill.bill WHERE id = 'bi-9901'`), {
    status: 'approved', approved: '2041-02-04', approver: camille,
  })

  // Approving it again is refused as already done.
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold('fold_approve', 5, 'bill:bill:approve', { bill: 'bi-9901' }, camille, '2041-02-04'), /bi-9901 is approved already/)
  await db.query('ROLLBACK TO SAVEPOINT refused')

  await fold('fold_pay', 6, 'bill:bill:pay', { bill: 'bi-9901' }, julien, '2041-02-10')
  assert.deepEqual(await one(`SELECT status, to_char(paid, 'YYYY-MM-DD') AS paid FROM bill.bill WHERE id = 'bi-9901'`), { status: 'paid', paid: '2041-02-10' })

  // A second bill, recorded but not yet approved: paying it out of order
  // is refused, its lifecycle skipped.
  await fold('fold_record', 7, 'bill:bill:record', recorded('bi-9902', 'FA-9902'))
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold('fold_pay', 8, 'bill:bill:pay', { bill: 'bi-9902' }, julien, '2041-02-10'), /bi-9902 is recorded, and cannot become paid/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})
