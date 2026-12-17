// What each contact owes reads each end as its reader, on a database
// holding the app's core, the contact and invoice feats and this graft:
// `standing` reads the contacts through contact's published query and
// the invoices through invoice's, so read whole it shows the contact and
// what its invoice leaves owed, and a reader in no circle, who reads
// neither, reads no row of it. The slice's other tests share the
// database, so this one keeps to a contact, a series and an invoice of
// its own. Run by `cella test slice contact-invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const nobody = 'nobody@test.example'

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

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO contact.contact (id, name, client) VALUES ('reads-shop', 'Reads Shop', 'active')`)
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('R-2027', 2)`)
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
})

after(async () => {
  await db.end()
})

test('standing reads the contact and its invoice as its reader: read whole it shows what is owed, a reader in no circle no row', async () => {
  const base = (await db.query<{ base: string }>('SELECT cella.base()::text AS base')).rows[0].base
  assert.deepEqual(await standing(), [{ contact: 'reads-shop', currency: base, owed: 60000, credit: 0 }], 'read whole, the contact and what its invoice leaves owed')
  assert.deepEqual(await standing(nobody), [], 'a reader in no circle reads neither the contact nor its invoice, so no row')
})
