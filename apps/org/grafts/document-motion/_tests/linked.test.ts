// What a motion's message links, on a database holding the app's core,
// the motion and document feats and this graft: `document_motion.linked`
// reads document through its query as its reader, so a link names a
// document only to whoever reads it. Run by `cella test slice
// document-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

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
  await db.query(`INSERT INTO document.document (id, title) VALUES ('statutes', 'Statutes')`)
})

after(async () => {
  await db.end()
})

test('a link names a document only to whoever reads it: one who reads none of the assembly\'s documents reads no document by it', async () => {
  const sql = `SELECT document_motion.linked('Statutes') AS d`
  assert.deepEqual((await db.query(sql)).rows, [{ d: 'statutes' }])
  assert.deepEqual(await readsAs('nobody@lanterne.example', sql), [{ d: null }])
})
