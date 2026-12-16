// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the contact and invoice feats and
// this graft, in a transaction rolled back after: the log folded by
// contact-invoice's SQL fold and replayed by its evolve gives the same
// billings, row for row, the last link of an invoice winning and another
// slice's entry linking nothing; replay starts from the billings the
// founding carried. Run by `cella test slice contact-invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'julien@evolved.example', date: '2041-01-15', payload, v: versions })

// Folds each of contact-invoice's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'contact-invoice:billing:link') {
      await db.query('SELECT contact_invoice.fold_link($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  // The invoices' lines balancing them is checked at commit, which this
  // transaction, rolled back, never reaches.
  await db.query('BEGIN')
  await db.query(`INSERT INTO contact.contact (id, name, client) VALUES ('evolved-shop', 'Evolved Shop', 'active'), ('evolved-press', 'Evolved Press', 'lead')`)
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('E-2041', 4)`)
  await db.query(
    `INSERT INTO invoice.invoice (id, series, number, issued, due, bill_to, label, net, total)
     SELECT 'E-2041-000' || n, 'E-2041', n, '2041-01-02', '2041-02-01', 'Evolved Shop', 'Design', cella.amount(60000), cella.amount(60000) FROM generate_series(1, 3) n`,
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same billings, row for row, the last link winning', async () => {
  const log = [
    entry(1, 'contact-invoice:billing:link', { invoice: 'E-2041-0001', contact: 'evolved-shop', circle: 'assembly' }),
    entry(2, 'contact-invoice:billing:link', { invoice: 'E-2041-0002', contact: 'evolved-shop', circle: 'assembly' }),
    entry(3, 'contact-invoice:billing:link', { invoice: 'E-2041-0001', contact: 'evolved-press', circle: 'assembly' }),
    entry(4, 'contact:contact:update', { contact: 'evolved-shop', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { invoice: 'E-2041-0001', contact: 'evolved-press' },
    { invoice: 'E-2041-0002', contact: 'evolved-shop' },
  ])
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the billings the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'contact_invoice.billing', rows: [{ circle, invoice: 'E-2041-0002', contact: 'evolved-shop' }, { circle, invoice: 'E-2041-0003', contact: 'evolved-shop' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, entry(2, 'contact-invoice:billing:link', { invoice: 'E-2041-0003', contact: 'evolved-press', circle })]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { invoice: 'E-2041-0002', contact: 'evolved-shop' },
    { invoice: 'E-2041-0003', contact: 'evolved-press' },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
