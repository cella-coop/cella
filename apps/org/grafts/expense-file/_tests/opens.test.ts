// Who a power over expenses opens a receipt to, on a database holding the
// app's core and the expense and file feats: a seat whose mandate approves
// or reimburses expenses opens receipts and nothing else, and no seat
// opens nothing beyond what the file feat does. Run by `cella test slice
// expense-file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { opens } from '../server/api/index.ts'

const db = new pg.Client()
const julien = 'julien@lanterne.example'
const camille = 'camille@lanterne.example'
const sofia = 'sofia@lanterne.example'

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Julien'), ($2, 'Camille'), ($3, 'Sofia') ON CONFLICT DO NOTHING`, [julien, camille, sofia])
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('finance', 'ag', 'Finance'), ('manager', 'ag', 'Manager')`)
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('finance', 'ag', 'reimburse-expense', 'm-2026-001/1', '2026-01-01'), ('manager', 'ag', 'hire-worker', 'm-2026-001/2', '2026-01-01')`)
  await db.query(`INSERT INTO circle.tenure (circle, holder, role, until) VALUES ('ag', $1, 'finance', NULL), ('ag', $2, 'manager', NULL)`, [julien, camille])
  await db.query(
    `WITH b AS (INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded) VALUES
       ('bl-9001', 'expense-receipt', $1, 'ticket.pdf', 'application/pdf', 1, '\\x00', $1, '2026-10-20'),
       ('bl-9002', 'none', NULL, 'statuts.pdf', 'application/pdf', 1, '\\x00', $2, '2025-08-25'))
     INSERT INTO file.file (id, blob, class, subject, uploader) VALUES
       ('fi-9001', 'bl-9001', 'expense-receipt', $1, $1),
       ('fi-9002', 'bl-9002', 'none', NULL, $2)`,
    [sofia, camille],
  )
})

after(async () => {
  await db.end()
})

test('a power over expenses opens receipts, and only receipts', async () => {
  assert.equal(await opens(db, 'fi-9001', julien), true)
  assert.equal(await opens(db, 'fi-9002', julien), false)
})

test('a power to hire opens no receipt', async () => {
  assert.equal(await opens(db, 'fi-9001', camille), false)
})

test('no seat opens nothing, and no one acting opens nothing', async () => {
  assert.equal(await opens(db, 'fi-9001', sofia), false)
  assert.equal(await opens(db, 'fi-9001', null), false)
  assert.equal(await opens(db, 'fi-9009', julien), false)
})
