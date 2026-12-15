// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the expense and project feats and
// this graft, in a transaction rolled back after: the log folded by
// expense-project's SQL fold and replayed by its evolve files the same
// expenses under the same projects, row for row, the last filing of an
// expense winning and another slice's entry filing nothing; replay starts
// from the filings the founding carried. Run by `cella test slice
// expense-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'sofia@evolved.example', date: '2041-04-01', payload, v: versions })

// Folds each of expense-project's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'expense-project:expense:rebill') {
      await db.query('SELECT expense_project.fold_rebill($1)', [{ ...e, cause: null }])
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

test('a log folded by the SQL fold and replayed by evolve files the same expenses, row for row, the last filing winning', async () => {
  const log = [
    entry(1, 'expense-project:expense:rebill', { expense: 'ex-9301', project: 'pr-9301' }),
    entry(2, 'expense-project:expense:rebill', { expense: 'ex-9302', project: 'pr-9301' }),
    entry(3, 'expense-project:expense:rebill', { expense: 'ex-9301', project: 'pr-9302' }),
    entry(4, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [{ expense: 'ex-9301', project: 'pr-9302' }, { expense: 'ex-9302', project: 'pr-9301' }])
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the filings the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'expense_project.rebill', rows: [{ circle, expense: 'ex-9401', project: 'pr-9401' }, { circle, expense: 'ex-9402', project: 'pr-9401' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, entry(2, 'expense-project:expense:rebill', { expense: 'ex-9402', project: 'pr-9402' })]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [{ expense: 'ex-9401', project: 'pr-9401' }, { expense: 'ex-9402', project: 'pr-9402' }])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
