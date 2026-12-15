// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the document and membership feats
// and this graft, in a transaction rolled back after: the log folded by
// document-membership's SQL fold and replayed by its evolve gives the
// same readings, row for row, a member's first reading of a version
// keeping its day and another slice's entry reading nothing; replay
// starts from the readings the founding carried. Run by `cella test
// slice document-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const [ines, lea] = ['ines@evolved.example', 'lea@evolved.example']

const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: ines, date, payload, v: versions })

// Folds each of document-membership's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'document-membership:version:read') {
      await db.query('SELECT document_membership.fold_read($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same readings, row for row, the first day kept', async () => {
  const log = [
    entry(1, 'document-membership:version:read', '2041-04-01', { version: 'rules@9301', member: ines }),
    entry(2, 'document-membership:version:read', '2041-04-02', { version: 'rules@9301', member: lea }),
    entry(3, 'document-membership:version:read', '2041-04-01', { version: 'rules@9301', member: ines }),
    entry(4, 'contact:contact:update', '2041-04-03', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { version: 'rules@9301', member: ines, read: '2041-04-01' },
    { version: 'rules@9301', member: lea, read: '2041-04-02' },
  ])
  assert.deepEqual(await against(db, state, ['rules@9301']), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the readings the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'document_membership.reading', rows: [{ circle, version: 'rules@9401', member: ines, read: '2041-03-01' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', '2041-04-01', { carried })
  const logged = [
    founding,
    entry(2, 'document-membership:version:read', '2041-04-02', { version: 'rules@9401', member: ines }),
    entry(3, 'document-membership:version:read', '2041-04-02', { version: 'rules@9401', member: lea }),
  ]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { version: 'rules@9401', member: ines, read: '2041-03-01' },
    { version: 'rules@9401', member: lea, read: '2041-04-02' },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, ['rules@9401']), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
