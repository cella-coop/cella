// What expense-file's reads show of a receipt to each reader, on a
// database holding the app's core, the expense and file feats and this
// graft. A receipt shows to a reader of either end, the other as
// Restricted: Desk's expense holds a receipt that a reader of Desk does
// not read, a file of class expense-receipt about the expense's member,
// which an approver of Yard's expenses reads as the file feat lets them.
// The expense's receipts, read as a reader of Desk alone, show the
// receipt as a Restricted row, and count it, as the Receipts column and
// `counts` do; read as an approver of Yard alone, who reads the receipt
// and not the expense, they show nothing, since each read is limited to
// an expense its reader reads; read as a reader of both, the receipt
// whole. Its fixtures are made in each read's own transaction and rolled
// back. Run by `cella test slice expense-file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { counts, receipted, receipts } from '../server/drivers/pg/receipt.ts'

const db = new pg.Client()
const member = 'reads-member@test.example'
const desk = 'desk-reader@test.example'
const yard = 'yard-approver@test.example'
const both = 'both-reader@test.example'

// Desk's expense with its receipt, a reader of Desk, an approver of
// Yard's expenses, and one who is both.
async function fixtures() {
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(
    `INSERT INTO person.person (address, name) VALUES ($1, 'Member'), ($2, 'Desk reader'), ($3, 'Yard approver'), ($4, 'Both reader')`,
    [member, desk, yard, both],
  )
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-approver', 'reads-yard', 'Yard approver')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-801/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-approver', circle.assembly(), 'approve-expense', 'm-2026-801/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-approver'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-approver')`,
    [desk, yard, both],
  )
  await db.query(
    `INSERT INTO expense.expense (circle, id, member, day, label, category, net) VALUES ('reads-desk', 'ex-8001', $1, '2026-10-19', 'Courier', '624', cella.amount(4000))`,
    [member],
  )
  await db.query(
    `WITH b AS (INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded) VALUES
       ('bl-8001', 'expense-receipt', $1, 'courier.pdf', 'application/pdf', 1, '\\x00', $1, '2026-10-20'))
     INSERT INTO file.file (id, blob, class, subject, uploader) VALUES ('fi-8001', 'bl-8001', 'expense-receipt', $1, $1)`,
    [member],
  )
  await db.query(`INSERT INTO expense_file.receipt (expense, file) VALUES ('ex-8001', 'fi-8001')`)
}

// What `read` gives `actor` on the app's role, over the fixtures, in a
// transaction rolled back.
async function reading<T>(actor: string, read: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')
  try {
    await fixtures()
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return await read()
  } finally {
    await db.query('ROLLBACK')
  }
}

const held = (actor: string) => reading(actor, async () => (await receipts(db, ['ex-8001']))[0])
const column = (actor: string) => reading(actor, async () => (await db.query(`SELECT id, receipts FROM (${receipted}) x WHERE id = 'ex-8001'`)).rows)
const counted = (actor: string) => reading(actor, async () => (await counts(db))['ex-8001'] ?? null)
// Whether `actor` reads each end: the expense, and the receipt's file.
const ends = (actor: string) =>
  reading(actor, async () => ({
    expense: (await db.query(`SELECT 1 FROM expense.claims WHERE id = 'ex-8001'`)).rowCount === 1,
    file: (await db.query(`SELECT 1 FROM file.kept WHERE id = 'fi-8001'`)).rowCount === 1,
  }))

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
})

after(async () => {
  await db.end()
})

test('a reader of the expense alone reads its receipt as a Restricted row, and counts it', async () => {
  assert.deepEqual(await ends(desk), { expense: true, file: false }, 'a reader of Desk reads its expense, not its receipt')
  assert.deepEqual(await held(desk), [{ id: null, name: null, type: null, size: null, uploaded: null }], 'the receipt is Restricted: no id, name, type, size or day')
  assert.deepEqual(await column(desk), [{ id: 'ex-8001', receipts: 1 }], 'the Receipts column counts it, as the list shows it')
  assert.deepEqual(await counted(desk), { receipts: 1 })
})

test('a reader of the receipt alone reads none of an expense they do not read', async () => {
  assert.deepEqual(await ends(yard), { expense: false, file: true }, "an approver of Yard reads every receipt, not Desk's expense")
  assert.deepEqual(await held(yard), [], 'an expense they do not read lists them no receipt')
  assert.deepEqual(await column(yard), [], 'nor shows them its row')
  assert.equal(await counted(yard), null)
})

test('a reader of both ends reads the receipt whole', async () => {
  assert.deepEqual(await ends(both), { expense: true, file: true })
  assert.deepEqual(await held(both), [{ id: 'fi-8001', name: 'courier.pdf', type: 'application/pdf', size: 1, uploaded: '2026-10-20' }])
  assert.deepEqual(await column(both), [{ id: 'ex-8001', receipts: 1 }])
  assert.deepEqual(await counted(both), { receipts: 1 })
})
