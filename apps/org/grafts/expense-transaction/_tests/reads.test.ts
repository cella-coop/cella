// A posting shows to a reader of either end, the other as Restricted, on
// a database holding the app's core, the expense and transaction feats and
// this graft: Desk's expense is charged by an entry the books' circle keeps.
// The expense's postings, read as a reader of Desk alone, show the entry as
// one Restricted row, its event alone, none of its amounts; read as a
// reader of the books alone, who reads no expense of Desk's, none; read as a
// reader of both, every line whole. The slice's other tests share the
// database, so this one keeps to circles, people, an expense and an entry of
// its own. Run by `cella test slice expense-transaction`.
//
// From the entry's side, what it posts reads as one Restricted row, its id
// null, to a reader of the books alone; whole to a reader of both; and as
// nothing to a reader of the other end alone, who cannot read the entry.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { postings, posts } from '../server/drivers/pg/posting.ts'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const books = 'books-reader@test.example'
const both = 'both-reader@test.example'
let entry = ''

// An expense's postings as `actor` reads them on the app's role, in a
// transaction rolled back.
async function read(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await postings(db, ['ex-8801']))[0]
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
  // Desk reads its expenses by `read`; the books' circle keeps the journal,
  // read by `carry-books`; and a reader of each and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Books reader'), ($3, 'Both reader')`, [desk, books, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-books-keeper', 'reads-books', 'Books keeper')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-312/1', '2026-01-01', 'reads-desk'),
       ('reads-books-keeper', circle.assembly(), 'carry-books', 'm-2026-312/2', '2026-01-01', 'reads-books')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-books', $2, 'reads-books-keeper'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-books', $3, 'reads-books-keeper')`,
    [desk, books, both],
  )
  // An expense another member claimed, approved.
  await db.query(
    `INSERT INTO expense.expense (circle, id, member, day, label, category, net, status, submitted, decided, decider)
     VALUES ('reads-desk', 'ex-8801', 'hugo@test.example', '2027-01-04', 'Paper', '606', cella.amount(120_00),
             'approved', '2027-01-04', '2027-01-05', 'ana@test.example')`,
  )
  // Its charge, balanced at commit, kept by the books' circle.
  await db.query('BEGIN')
  entry = (await db.query<{ id: string }>(`INSERT INTO transaction.entry (circle, date, label) VALUES ('reads-books', '2027-01-05', 'Expense ex-8801') RETURNING id`)).rows[0].id
  await db.query(
    `INSERT INTO transaction.line (circle, entry, n, account, side, amount) VALUES
       ('reads-books', $1, 1, '606', 'debit', cella.amount(120_00)), ('reads-books', $1, 2, '421', 'credit', cella.amount(120_00))`,
    [entry],
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO expense_transaction.posting (entry, expense, event) VALUES ($1, 'ex-8801', 'charge')`, [entry])
})

after(async () => {
  await db.end()
})

test('a reader of the expense alone reads its entry as one Restricted row, its event alone, none of its amounts', async () => {
  assert.deepEqual(await read(desk), [{ id: null, entry: null, event: 'charge', date: null, account: null, side: null, cents: null }])
})

test('a reader of the books alone reads no posting of an expense they cannot read', async () => {
  assert.deepEqual(await read(books), [])
})

test('a reader of both ends reads every line whole', async () => {
  assert.deepEqual(await read(both), [
    { id: `${entry}/1`, entry, event: 'charge', date: '2027-01-05', account: '606', side: 'debit', cents: 120_00 },
    { id: `${entry}/2`, entry, event: 'charge', date: '2027-01-05', account: '421', side: 'credit', cents: 120_00 },
  ])
})

test("from the entry's side, a reader of the books alone reads the expense it posts as one Restricted row, its id null", async () => {
  assert.deepEqual(await entered(books), [{ expense: null, event: 'charge' }])
})

test("from the entry's side, a reader of both ends reads the expense it posts whole", async () => {
  assert.deepEqual(await entered(both), [{ expense: 'ex-8801', event: 'charge' }])
})

test("from the entry's side, a reader of the expense alone, who cannot read the entry, reads nothing", async () => {
  assert.deepEqual(await entered(desk), [])
})
