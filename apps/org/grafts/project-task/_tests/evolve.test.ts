// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the project and task feats and
// this graft, in a transaction rolled back after: the log folded by
// project-task's SQL folds and replayed by its evolve files the same
// tasks under the same projects and milestones, row for row, the last
// filing of a task winning, a creation naming no project and another
// slice's entry filing nothing; replay starts from the filings the
// founding carried. Run by `cella test slice project-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'sacha@evolved.example', date: '2041-01-15', payload, v: versions })

// Folds each of project-task's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'project-task:task:file') {
      await db.query('SELECT project_task.fold_file($1)', [{ ...e, cause: null }])
    } else if (e.op === 'task:task:create') {
      await db.query('SELECT project_task.fold_create($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('evolving', 'Evolving', '2041-01-01'), ('reevolving', 'Reevolving', '2041-01-01')`)
  await db.query(`INSERT INTO project.milestone (project, n, title) VALUES ('evolving', 1, 'Proofs')`)
  await db.query(
    `INSERT INTO task.task (id, title, created) VALUES ('t-9301', 'Evolve the proofs', '2041-01-15'), ('t-9302', 'Evolve alone', '2041-01-15'), ('t-9303', 'Evolve the list', '2041-01-15')`,
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve files the same tasks, row for row, the last filing winning', async () => {
  const log = [
    entry(1, 'task:task:create', { task: 't-9301', created: '2041-01-15', project: 'evolving', milestone: 1 }),
    entry(2, 'task:task:create', { task: 't-9302', created: '2041-01-15' }),
    entry(3, 'project-task:task:file', { task: 't-9301', project: 'reevolving' }),
    entry(4, 'project-task:task:file', { task: 't-9302', project: 'evolving', milestone: 1 }),
    entry(5, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { task: 't-9301', project: 'reevolving', milestone: null },
    { task: 't-9302', project: 'evolving', milestone: 1 },
  ])
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the filings the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'project_task.filing', rows: [{ circle, task: 't-9302', project: 'evolving', milestone: 1 }, { circle, task: 't-9303', project: 'evolving', milestone: null }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, entry(2, 'project-task:task:file', { task: 't-9303', project: 'reevolving' })]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { task: 't-9302', project: 'evolving', milestone: 1 },
    { task: 't-9303', project: 'reevolving', milestone: null },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
