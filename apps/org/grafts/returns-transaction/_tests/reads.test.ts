// A link shows to a reader of either end, the other as Restricted, on a
// database holding the app's core, the returns and transaction feats and
// this graft: Desk's distribution of 2088 is posted by an entry the
// books' circle keeps. Where it stands, read as a reader of Desk alone,
// shows the entry as Restricted, posted but its id null; read as a reader
// of the books alone, who reads no distribution of Desk's, nothing
// posted; read as a reader of both, the entry. The slice's other tests
// share the database, so this one keeps to circles, people, a
// distribution and an entry of its own. Run by `cella test slice
// returns-transaction`.
//
// From the entry's side, what it posts reads as one Restricted row, its id
// null, to a reader of the books alone; whole to a reader of both; and as
// nothing to a reader of the other end alone, who cannot read the entry.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { posted, posts } from '../server/drivers/pg/posted.ts'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const books = 'books-reader@test.example'
const both = 'both-reader@test.example'
let entry = ''

// Where the distribution stands as `actor` reads it on the app's role, in
// a transaction rolled back.
async function read(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await posted(db, ['reads-2088']))[0]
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
  // Desk reads its distributions by `read`; the books' circle keeps the
  // journal, read by `carry-books`; and a reader of each and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Books reader'), ($3, 'Both reader')`, [desk, books, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-books-keeper', 'reads-books', 'Books keeper')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-315/1', '2026-01-01', 'reads-desk'),
       ('reads-books-keeper', circle.assembly(), 'carry-books', 'm-2026-315/2', '2026-01-01', 'reads-books')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-books', $2, 'reads-books-keeper'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-books', $3, 'reads-books-keeper')`,
    [desk, books, both],
  )
  await db.query(
    `INSERT INTO returns.distribution (circle, id, year, surplus, basis, approved, distributed)
     VALUES ('reads-desk', 'reads-2088', 2088, cella.amount(1000_00), 'equal', '2089-03-01', '2089-03-02')`,
  )
  // Its posting, balanced at commit, kept by the books' circle.
  await db.query('BEGIN')
  entry = (await db.query<{ id: string }>(`INSERT INTO transaction.entry (circle, date, label) VALUES ('reads-books', '2089-03-02', 'Surplus 2088') RETURNING id`)).rows[0].id
  await db.query(
    `INSERT INTO transaction.line (circle, entry, n, account, side, amount) VALUES
       ('reads-books', $1, 1, '120', 'debit', cella.amount(1000_00)), ('reads-books', $1, 2, '1061', 'credit', cella.amount(1000_00))`,
    [entry],
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO returns_transaction.distribution (distribution, entry) VALUES ('reads-2088', $1)`, [entry])
})

after(async () => {
  await db.end()
})

test('a reader of the distribution alone reads its entry as Restricted, posted but its id null', async () => {
  assert.deepEqual(await read(desk), { entry: { id: null }, approved: true, distributed: true })
})

test('a reader of the books alone reads nothing posted of a distribution they cannot read', async () => {
  assert.deepEqual(await read(books), { entry: null, approved: false, distributed: false })
})

test('a reader of both ends reads the entry', async () => {
  assert.deepEqual(await read(both), { entry: { id: entry }, approved: true, distributed: true })
})

test("from the entry's side, a reader of the books alone reads the distribution it posts as one Restricted row, its id null", async () => {
  assert.deepEqual(await entered(books), [{ distribution: null }])
})

test("from the entry's side, a reader of both ends reads the distribution it posts whole", async () => {
  assert.deepEqual(await entered(both), [{ distribution: 'reads-2088' }])
})

test("from the entry's side, a reader of the distribution alone, who cannot read the entry, reads nothing", async () => {
  assert.deepEqual(await entered(desk), [])
})
