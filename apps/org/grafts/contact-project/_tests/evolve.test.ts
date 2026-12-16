// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the contact and project feats and
// this graft, in a transaction rolled back after: the log folded by
// contact-project's SQL fold and replayed by its evolve gives the same
// commissions, row for row, the last link of a project winning and
// another slice's entry linking nothing; replay starts from the
// commissions the founding carried. Run by `cella test slice
// contact-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'sacha@evolved.example', date: '2041-01-15', payload, v: versions })

// Folds each of contact-project's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'contact-project:project:link') {
      await db.query('SELECT contact_project.fold_link($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO contact.contact (id, name, client) VALUES ('evolved-shop', 'Evolved Shop', 'active'), ('evolved-press', 'Evolved Press', 'lead')`)
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('evolved-site', 'Evolved, site', '2041-01-02'), ('evolved-book', 'Evolved, book', '2041-01-02'), ('evolved-fair', 'Evolved, fair', '2041-01-02')`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same commissions, row for row, the last link winning', async () => {
  const log = [
    entry(1, 'contact-project:project:link', { project: 'evolved-site', contact: 'evolved-shop', circle: 'assembly' }),
    entry(2, 'contact-project:project:link', { project: 'evolved-book', contact: 'evolved-shop', circle: 'assembly' }),
    entry(3, 'contact-project:project:link', { project: 'evolved-site', contact: 'evolved-press', circle: 'assembly' }),
    entry(4, 'contact:contact:update', { contact: 'evolved-shop', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { project: 'evolved-site', contact: 'evolved-press' },
    { project: 'evolved-book', contact: 'evolved-shop' },
  ])
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the commissions the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'contact_project.commission', rows: [{ circle, project: 'evolved-book', contact: 'evolved-shop' }, { circle, project: 'evolved-fair', contact: 'evolved-shop' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, entry(2, 'contact-project:project:link', { project: 'evolved-fair', contact: 'evolved-press', circle })]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { project: 'evolved-book', contact: 'evolved-shop' },
    { project: 'evolved-fair', contact: 'evolved-press' },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
