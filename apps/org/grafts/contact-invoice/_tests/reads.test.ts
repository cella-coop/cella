// What each contact owes reads each end as its reader, on a database
// holding the app's core, the contact and invoice feats and this graft:
// `standing` reads the contacts through contact's published query and
// the invoices through invoice's, so read whole it shows the contact and
// what its invoice leaves owed, and a reader in no circle, who reads
// neither, reads no row of it. A billing shows to a reader of either
// end, the other as Restricted: Desk's invoice bills Yard's contact, so
// whom it bills, the Client column and the contact's invoices, read as a
// reader of Desk alone, show the contact as Restricted, as a reader of
// Yard alone show the invoice as a Restricted row, and as a reader of
// both show each whole. Run by `cella test slice contact-invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { billed, bills, contactOf } from '../server/drivers/pg/billing.ts'

const db = new pg.Client()
const nobody = 'nobody@test.example'
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'

// The contact's standing, as `actor` reads it on the app's role, or
// read whole where there is none.
async function standing(actor?: string) {
  await db.query('BEGIN')
  if (actor) {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
  }
  const { rows } = await db.query<{ contact: string; currency: string; owed: string; credit: string }>(
    `SELECT contact, currency, owed, credit FROM contact_invoice.standing WHERE contact = 'reads-shop'`,
  )
  await db.query('COMMIT')
  return rows.map((r) => ({ ...r, owed: Number(r.owed), credit: Number(r.credit) }))
}

// What `read` gives `actor` on the app's role, in a transaction rolled
// back.
async function reading<T>(actor: string, read: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return await read()
  } finally {
    await db.query('ROLLBACK')
  }
}

const client = (actor: string) => reading(actor, async () => (await billed(db, ['R-2027-0002']))[0].contact)
const column = (actor: string) =>
  reading(actor, async () => (await db.query(`SELECT id, contact, contact_id FROM (${contactOf}) x WHERE id = 'R-2027-0002'`)).rows)
const invoices = (actor: string) => reading(actor, async () => (await bills(db, ['reads-yard']))[0])

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO contact.contact (id, name, client) VALUES ('reads-shop', 'Reads Shop', 'active')`)
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('R-2027', 3)`)
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO invoice.invoice (id, series, number, issued, due, bill_to, label, net, total)
     VALUES ('R-2027-0001', 'R-2027', 1, '2027-01-04', '2027-02-03', 'Reads Shop', 'Design', cella.amount(60000), cella.amount(60000))`,
  )
  await db.query(
    `INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ('R-2027-0001', 1, 'Design, 1 day', 1, cella.amount(60000), cella.amount(60000), 0)`,
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO contact_invoice.billing (invoice, contact) VALUES ('R-2027-0001', 'reads-shop')`)

  // Desk's invoice billing Yard's contact, and a reader of each circle
  // and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-301/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-301/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(`INSERT INTO contact.contact (circle, id, name, client) VALUES ('reads-yard', 'reads-yard', 'Yard Shop', 'active')`)
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, label, net, total)
     VALUES ('reads-desk', 'R-2027-0002', 'R-2027', 2, '2027-01-05', '2027-02-04', 'Yard Shop', 'Survey', cella.amount(30000), cella.amount(30000))`,
  )
  await db.query(
    `INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ('R-2027-0002', 1, 'Survey, half a day', 1, cella.amount(30000), cella.amount(30000), 0)`,
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO contact_invoice.billing (invoice, contact) VALUES ('R-2027-0002', 'reads-yard')`)
})

after(async () => {
  await db.end()
})

test('standing reads the contact and its invoice as its reader: read whole it shows what is owed, a reader in no circle no row', async () => {
  const base = (await db.query<{ base: string }>('SELECT cella.base()::text AS base')).rows[0].base
  assert.deepEqual(await standing(), [{ contact: 'reads-shop', currency: base, owed: 60000, credit: 0 }], 'read whole, the contact and what its invoice leaves owed')
  assert.deepEqual(await standing(nobody), [], 'a reader in no circle reads neither the contact nor its invoice, so no row')
})

test('a reader of the invoice alone reads its contact as Restricted, its id and name never', async () => {
  assert.deepEqual(await client(desk), { id: null, name: null }, 'whom it bills is Restricted, not unbilled')
  assert.deepEqual(await column(desk), [{ id: 'R-2027-0002', contact: 'Restricted', contact_id: null }], 'the Client column names it Restricted, with no id')
  assert.deepEqual(await invoices(desk), [], 'a contact they do not read lists them no invoice')
})

test("a reader of the contact alone reads its invoice as a Restricted row, its amounts never", async () => {
  assert.equal(await client(yard), null, 'an invoice they do not read shows them whom it bills of none')
  assert.deepEqual(
    await invoices(yard),
    [{ id: null, label: null, issued: null, currency: null, total: null, owed: null, state: null }],
    "the contact's invoice is Restricted: no id, label, day, currency, amount or state",
  )
})

test('a reader of both ends reads the billing whole', async () => {
  assert.deepEqual(await client(both), { id: 'reads-yard', name: 'Yard Shop' })
  assert.deepEqual(await column(both), [{ id: 'R-2027-0002', contact: 'Yard Shop', contact_id: 'reads-yard' }])
  const read = await invoices(both)
  assert.deepEqual(
    read.map((b) => [b.id, b.label, b.total, b.owed]),
    [['R-2027-0002', 'Survey', 30000, 30000]],
  )
})
