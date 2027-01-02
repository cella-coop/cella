// A member's reading, on a database holding the app's core, the document
// and member feats and this graft: the texts each member is to read are
// every document's binding version, a later adoption asking a new
// reading; and `document_membership.reads`, that a reading is marked on
// its day, of a version that exists, whose record the op registers as the
// payload's member. Run by `cella test slice document-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ines = 'ines@lanterne.example'
const lea = 'lea@lanterne.example'

const all = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows as R[]
const reads = async (payload: object) => (await all<{ r: string | null }>('SELECT document_membership.reads($1) AS r', [payload]))[0].r

// What `actor`, who holds no mandate here, reads of `sql` as the app,
// through the row-level policies the feats' queries read under.
const readsAs = async (actor: string, sql: string) => {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await db.query(sql)).rows
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Inès Haddad') ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, shares, invited) VALUES ($1, 'invited', 0, '2026-09-30')`, [ines])
  await db.query(`WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Léa Bernard') ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2022-01-10', 20)`, [lea])
  await db.query(`INSERT INTO document.document (id, title) VALUES ('internal-rules', 'Internal rules'), ('rate-card', 'Rate card')`)
  await db.query(`INSERT INTO document.adoption (receipt, document, version, base, adopted) VALUES (1, 'internal-rules', 'internal-rules@2', NULL, '2025-06-20')`)
  await db.query(`INSERT INTO document_membership.reading (version, member, read) VALUES ('internal-rules@2', $1, '2025-06-21')`, [lea])
})

after(async () => {
  await db.end()
})

test('each member is to read every binding version, and Léa has read the internal rules', async () => {
  const rows = await all<{ member: string; version: string; read: string | null }>(
    `SELECT member, version, to_char(read, 'YYYY-MM-DD') AS read FROM document_membership.texts ORDER BY member`,
  )
  assert.deepEqual(rows, [
    { member: ines, version: 'internal-rules@2', read: null },
    { member: lea, version: 'internal-rules@2', read: '2025-06-21' },
  ])
})

test('a later adoption asks everyone to read the new version', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO document.adoption (receipt, document, version, base, adopted) VALUES (2, 'internal-rules', 'internal-rules@3', 'internal-rules@2', '2026-06-20')`)
    const rows = await all<{ member: string; version: string; read: string | null }>(`SELECT member, version, read FROM document_membership.texts ORDER BY member`)
    assert.deepEqual(rows.map((r) => [r.member, r.version, r.read]), [
      [ines, 'internal-rules@3', null],
      [lea, 'internal-rules@3', null],
    ])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the guard judges no reading anyone\'s own: the op registers whose record it concerns, the member the payload names, and core\'s guard on mark-read judges it', async () => {
  // Its next rule answers: this file adopts the version but saves none,
  // so `document.versions` holds no internal-rules@2.
  assert.equal(await reads({ member: ines, version: 'internal-rules@2' }), 'no version internal-rules@2. Name a version the org holds.')
  assert.equal((await all<{ whose: string | null }>('SELECT circle.whose($1, $2) AS whose', ['document-membership:version:read', { member: ines, version: 'internal-rules@2' }]))[0].whose, ines)
})

test('the texts read as their reader: one who reads no member and no document reads no text', async () => {
  const sql = `SELECT member, version FROM document_membership.texts`
  assert.notDeepEqual((await db.query(sql)).rows, [])
  assert.deepEqual(await readsAs('nobody@lanterne.example', sql), [])
})
