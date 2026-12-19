// A posting shows to a reader of either end, the other as Restricted, on
// a database holding the app's core, the invoice and transaction feats and
// this graft: Desk's invoice is issued by an entry the books' circle keeps.
// The invoice's postings, read as a reader of Desk alone, show the entry as
// one Restricted row, its event alone, none of its amounts; read as a
// reader of the books alone, who reads no invoice of Desk's, none; read as a
// reader of both, every line whole. The slice's other tests share the
// database, so this one keeps to circles, people, a series, an invoice
// and an entry of its own. Run by `cella test slice invoice-transaction`.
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

// An invoice's postings as `actor` reads them on the app's role, in a
// transaction rolled back.
async function read(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await postings(db, ['R-2088-0001']))[0]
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
  // Desk reads its invoices by `read`; the books' circle keeps the journal,
  // read by `carry-books`; and a reader of each and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Books reader'), ($3, 'Both reader')`, [desk, books, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-books-keeper', 'reads-books', 'Books keeper')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-313/1', '2026-01-01', 'reads-desk'),
       ('reads-books-keeper', circle.assembly(), 'carry-books', 'm-2026-313/2', '2026-01-01', 'reads-books')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-books', $2, 'reads-books-keeper'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-books', $3, 'reads-books-keeper')`,
    [desk, books, both],
  )
  // An invoice of one line, its net its line's, made in one transaction
  // since its lines balancing it is checked at commit.
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('R-2088', 2)`)
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, label, net, total)
     VALUES ('reads-desk', 'R-2088-0001', 'R-2088', 1, '2027-01-05', '2027-02-05', 'Yard Shop', 'Survey', cella.amount(120_00), cella.amount(120_00))`,
  )
  await db.query(
    `INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ('R-2088-0001', 1, 'Survey', 1, cella.amount(120_00), cella.amount(120_00), 0)`,
  )
  await db.query('COMMIT')
  // Its issue, balanced at commit, kept by the books' circle.
  await db.query('BEGIN')
  entry = (await db.query<{ id: string }>(`INSERT INTO transaction.entry (circle, date, label) VALUES ('reads-books', '2027-01-05', 'Invoice R-2088-0001') RETURNING id`)).rows[0].id
  await db.query(
    `INSERT INTO transaction.line (circle, entry, n, account, side, amount) VALUES
       ('reads-books', $1, 1, '411', 'debit', cella.amount(120_00)), ('reads-books', $1, 2, '706', 'credit', cella.amount(120_00))`,
    [entry],
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO invoice_transaction.posting (entry, invoice, event) VALUES ($1, 'R-2088-0001', 'issue')`, [entry])
})

after(async () => {
  await db.end()
})

test('a reader of the invoice alone reads its entry as one Restricted row, its event alone, none of its amounts', async () => {
  assert.deepEqual(await read(desk), [{ id: null, entry: null, event: 'issue', date: null, account: null, side: null, cents: null }])
})

test('a reader of the books alone reads no posting of an invoice they cannot read', async () => {
  assert.deepEqual(await read(books), [])
})

test('a reader of both ends reads every line whole', async () => {
  assert.deepEqual(await read(both), [
    { id: `${entry}/1`, entry, event: 'issue', date: '2027-01-05', account: '411', side: 'debit', cents: 120_00 },
    { id: `${entry}/2`, entry, event: 'issue', date: '2027-01-05', account: '706', side: 'credit', cents: 120_00 },
  ])
})

test("from the entry's side, a reader of the books alone reads the invoice it posts as one Restricted row, its id null", async () => {
  assert.deepEqual(await entered(books), [{ invoice: null, event: 'issue' }])
})

test("from the entry's side, a reader of both ends reads the invoice it posts whole", async () => {
  assert.deepEqual(await entered(both), [{ invoice: 'R-2088-0001', event: 'issue' }])
})

test("from the entry's side, a reader of the invoice alone, who cannot read the entry, reads nothing", async () => {
  assert.deepEqual(await entered(desk), [])
})
