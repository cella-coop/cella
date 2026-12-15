// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the membership and task feats and
// this graft, in a transaction rolled back after: the log folded by
// membership-task's SQL fold and replayed by its evolve gives the same
// assignees, row for row, the last assignment of a task winning, one
// naming no member taking it, and another slice's entry assigning
// nothing; replay starts from the assignments the founding carried. Run
// by `cella test slice membership-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const camille = 'camille@evolved.example'

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: camille, date: '2041-01-15', payload, v: versions })

// Folds each of membership-task's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'membership-task:task:assign') {
      await db.query('SELECT membership_task.fold_assign($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  for (const [address, name] of [[sacha, 'Sacha Evolved'], [camille, 'Camille Evolved']]) {
    await db.query(
      `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, $2) ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2020-01-02', 1)`,
      [address, name],
    )
  }
  await db.query(`INSERT INTO task.task (id, title, created) VALUES ('t-9301', 'Evolve the board', '2041-01-14'), ('t-9302', 'Evolve the list', '2041-01-14'), ('t-9303', 'Evolve the week', '2041-01-14')`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same assignees, row for row, the last winning and none taking a task', async () => {
  const log = [
    entry(1, 'membership-task:task:assign', { task: 't-9301', member: sacha }),
    entry(2, 'membership-task:task:assign', { task: 't-9302', member: sacha }),
    entry(3, 'membership-task:task:assign', { task: 't-9301', member: camille }),
    entry(4, 'membership-task:task:assign', { task: 't-9302', member: null }),
    entry(5, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [{ task: 't-9301', member: camille }])
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the assignments the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'membership_task.assignment', rows: [{ circle, task: 't-9302', member: sacha }, { circle, task: 't-9303', member: sacha }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, entry(2, 'membership-task:task:assign', { task: 't-9303', member: camille }), entry(3, 'membership-task:task:assign', { task: 't-9302', member: null })]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [{ task: 't-9303', member: camille }])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
