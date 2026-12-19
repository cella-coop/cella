// A posting shows to a reader of either end, the other as Restricted, on
// a database holding the app's core, the bill and transaction feats and
// this graft: Desk's bill is charged by an entry the books' circle keeps.
// The bill's postings, read as a reader of Desk alone, show the entry as
// one Restricted row, its event alone, none of its amounts; read as a
// reader of the books alone, who reads no bill of Desk's, none; read as a
// reader of both, every line whole. The slice's other tests share the
// database, so this one keeps to circles, people, a bill and an entry of
// its own. Run by `cella test slice bill-transaction`.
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

// A bill's postings as `actor` reads them on the app's role, in a
// transaction rolled back.
async function read(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await postings(db, ['bi-8801']))[0]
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
  // Desk reads its bills by `read`; the books' circle keeps the journal,
  // read by `carry-books`; and a reader of each and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Books reader'), ($3, 'Both reader')`, [desk, books, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-books-keeper', 'reads-books', 'Books keeper')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-311/1', '2026-01-01', 'reads-desk'),
       ('reads-books-keeper', circle.assembly(), 'carry-books', 'm-2026-311/2', '2026-01-01', 'reads-books')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-books', $2, 'reads-books-keeper'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-books', $3, 'reads-books-keeper')`,
    [desk, books, both],
  )
  // A bill of one line, its net its line's, made in one transaction since
  // its lines making its net is checked at commit.
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO bill.bill (circle, id, supplier, reference, issued, due, label, category, net, total, status, recorded, recorder, approved, approver)
     VALUES ('reads-desk', 'bi-8801', 'Reads Supplies', 'RS-1', '2027-01-04', '2027-02-04', 'Paper', '606', cella.amount(120_00), cella.amount(120_00),
             'approved', '2027-01-04', 'hugo@test.example', '2027-01-05', 'hugo@test.example')`,
  )
  await db.query(
    `INSERT INTO bill.line (circle, bill, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ('reads-desk', 'bi-8801', 1, 'Paper', 1, cella.amount(120_00), cella.amount(120_00), 0)`,
  )
  await db.query('COMMIT')
  // Its charge, balanced at commit, kept by the books' circle.
  await db.query('BEGIN')
  entry = (await db.query<{ id: string }>(`INSERT INTO transaction.entry (circle, date, label) VALUES ('reads-books', '2027-01-05', 'Bill bi-8801') RETURNING id`)).rows[0].id
  await db.query(
    `INSERT INTO transaction.line (circle, entry, n, account, side, amount) VALUES
       ('reads-books', $1, 1, '606', 'debit', cella.amount(120_00)), ('reads-books', $1, 2, '401', 'credit', cella.amount(120_00))`,
    [entry],
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO bill_transaction.posting (entry, bill, event) VALUES ($1, 'bi-8801', 'charge')`, [entry])
})

after(async () => {
  await db.end()
})

test('a reader of the bill alone reads its entry as one Restricted row, its event alone, none of its amounts', async () => {
  assert.deepEqual(await read(desk), [{ id: null, entry: null, event: 'charge', date: null, account: null, side: null, cents: null }])
})

test('a reader of the books alone reads no posting of a bill they cannot read', async () => {
  assert.deepEqual(await read(books), [])
})

test('a reader of both ends reads every line whole', async () => {
  assert.deepEqual(await read(both), [
    { id: `${entry}/1`, entry, event: 'charge', date: '2027-01-05', account: '606', side: 'debit', cents: 120_00 },
    { id: `${entry}/2`, entry, event: 'charge', date: '2027-01-05', account: '401', side: 'credit', cents: 120_00 },
  ])
})

test("from the entry's side, a reader of the books alone reads the bill it posts as one Restricted row, its id null", async () => {
  assert.deepEqual(await entered(books), [{ bill: null, event: 'charge' }])
})

test("from the entry's side, a reader of both ends reads the bill it posts whole", async () => {
  assert.deepEqual(await entered(both), [{ bill: 'bi-8801', event: 'charge' }])
})

test("from the entry's side, a reader of the bill alone, who cannot read the entry, reads nothing", async () => {
  assert.deepEqual(await entered(desk), [])
})
