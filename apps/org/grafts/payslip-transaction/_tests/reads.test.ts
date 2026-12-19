// A posting shows to a reader of either end, the other as Restricted, on
// a database holding the app's core, the payslip and transaction feats
// and this graft: Pay's run of 2088-01 is accrued by an entry the books'
// circle keeps. A payslip's postings, read as the member it pays, who
// reads the run they are paid in and no line of the books, show the entry
// as Restricted, its event alone; read as a reader of the books alone,
// who reads no run, none; read as a reader of both, the entry whole. The
// slice's other tests share the database, so this one keeps to circles,
// people, a run and an entry of its own. Run by `cella test slice
// payslip-transaction`.
//
// From the entry's side, what it posts reads as one Restricted row, its id
// null, to a reader of the books alone; whole to a reader of both; and as
// nothing to a reader of the other end alone, who cannot read the entry.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { postings, posts } from '../server/drivers/pg/posting.ts'

const db = new pg.Client()
const paid = 'paid-member@test.example'
const books = 'books-reader@test.example'
const both = 'both-reader@test.example'
let entry = ''

// The postings of the member's payslip as `actor` reads them on the
// app's role, in a transaction rolled back.
async function read(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await postings(db, [`2088-01~${paid}`]))[0]
  } finally {
    await db.query('ROLLBACK')
  }
}

// What the entry posts as `actor` reads it from the entry's side, on the
// app's role, in a transaction rolled back.
async function entered(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await posts(db, [entry]))[0]
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  // Pay prepares the runs, the books' circle keeps the journal, read by
  // `carry-books`; a member paid in the run, a reader of the books and a
  // reader of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-pay', 'Pay'), ('reads-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Paid member'), ($2, 'Books reader'), ($3, 'Both reader')`, [paid, books, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-pay-clerk', 'reads-pay', 'Pay clerk'), ('reads-books-keeper', 'reads-books', 'Books keeper')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-pay-clerk', circle.assembly(), 'prepare-payroll', 'm-2026-314/1', '2026-01-01', 'reads-pay'),
       ('reads-books-keeper', circle.assembly(), 'carry-books', 'm-2026-314/2', '2026-01-01', 'reads-books')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-books', $1, 'reads-books-keeper'), ('reads-pay', $2, 'reads-pay-clerk'), ('reads-books', $2, 'reads-books-keeper')`,
    [books, both],
  )
  // The run, its payslip and then its approval, after which its payslips
  // never change.
  await db.query(`INSERT INTO payslip.run (circle, month, generated) VALUES ('reads-pay', '2088-01', '2088-01-28')`)
  await db.query(
    `INSERT INTO payslip.payslip (circle, month, member, gross, employee, employer, net)
     VALUES ('reads-pay', '2088-01', $1, cella.amount(2000_00), cella.amount(440_00), cella.amount(900_00), cella.amount(1560_00))`,
    [paid],
  )
  await db.query(`UPDATE payslip.run SET approved = '2088-01-31', approver = 'hugo@test.example' WHERE month = '2088-01'`)
  // Its accrual, balanced at commit, kept by the books' circle.
  await db.query('BEGIN')
  entry = (await db.query<{ id: string }>(`INSERT INTO transaction.entry (circle, date, label) VALUES ('reads-books', '2088-01-31', 'Pay 2088-01') RETURNING id`)).rows[0].id
  await db.query(
    `INSERT INTO transaction.line (circle, entry, n, account, side, amount) VALUES
       ('reads-books', $1, 1, '641', 'debit', cella.amount(2000_00)), ('reads-books', $1, 2, '421', 'credit', cella.amount(2000_00))`,
    [entry],
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO payslip_transaction.posting (entry, month, event) VALUES ($1, '2088-01', 'accrual')`, [entry])
})

after(async () => {
  await db.end()
})

test('the member paid in the run reads its entry as Restricted, its event alone', async () => {
  assert.deepEqual(await read(paid), [{ id: null, entry: null, event: 'accrual', date: null }])
})

test('a reader of the books alone reads no posting of a run they cannot read', async () => {
  assert.deepEqual(await read(books), [])
})

test('a reader of both ends reads the entry whole', async () => {
  assert.deepEqual(await read(both), [{ id: entry, entry, event: 'accrual', date: '2088-01-31' }])
})

test("from the entry's side, a reader of the books alone reads the run it posts as one Restricted row, its id null", async () => {
  assert.deepEqual(await entered(books), [{ month: null, event: 'accrual' }])
})

test("from the entry's side, a reader of both ends reads the run it posts whole", async () => {
  assert.deepEqual(await entered(both), [{ month: '2088-01', event: 'accrual' }])
})

test("from the entry's side, a reader of the run alone, who cannot read the entry, reads nothing", async () => {
  assert.deepEqual(await entered(paid), [])
})
