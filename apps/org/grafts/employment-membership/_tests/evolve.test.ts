// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the employment and membership
// feats and this graft, in a transaction rolled back after: the log
// folded by employment-membership's SQL fold and replayed by its evolve
// gives the same candidacies, row for row, each opened on its entry's day
// and another slice's entry opening none; a second opening of a worker's
// candidacy is refused by both; replay starts from the candidacies the
// founding carried. Run by `cella test slice employment-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const [ines, hugo] = ['ines@evolved.example', 'hugo@evolved.example']

const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: ines, date, payload, v: versions })

// Folds each of employment-membership's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'employment-membership:candidacy:open') {
      await db.query('SELECT employment_membership.fold_open($1)', [{ ...e, cause: null }])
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

test('a log folded by the SQL fold and replayed by evolve gives the same candidacies, row for row', async () => {
  const log = [
    entry(1, 'employment-membership:candidacy:open', '2041-04-01', { worker: ines, from: '2040-03-01', to: '2041-03-31', shares: 20 }),
    entry(2, 'contact:contact:update', '2041-04-02', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
    entry(3, 'employment-membership:candidacy:open', '2041-04-03', { worker: hugo, from: '2040-01-15', to: '2041-04-02', shares: 25 }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { worker: ines, from: '2040-03-01', to: '2041-03-31', shares: 20, opened: '2041-04-01' },
    { worker: hugo, from: '2040-01-15', to: '2041-04-02', shares: 25, opened: '2041-04-03' },
  ])
  assert.deepEqual(await against(db, state, [ines, hugo]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('a second opening of a worker\'s candidacy is refused by the fold and by evolve', async () => {
  const log = [
    entry(1, 'employment-membership:candidacy:open', '2041-04-01', { worker: ines, from: '2040-03-01', to: '2041-03-31', shares: 20 }),
    entry(2, 'employment-membership:candidacy:open', '2041-05-01', { worker: ines, from: '2040-03-01', to: '2041-04-30', shares: 20 }),
  ]
  assert.throws(() => replay(log), /entry 2 opens ines@evolved\.example's candidacy, opened already on 2041-04-01/)
  await db.query('SAVEPOINT twice')
  await assert.rejects(fold(log))
  await db.query('ROLLBACK TO SAVEPOINT twice')
})

test('replay starts from the candidacies the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'employment_membership.candidacy', rows: [{ circle, worker: ines, from: '2039-09-01', to: '2040-08-31', shares: 20, opened: '2039-09-01' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', '2041-04-01', { carried })
  const logged = [founding, entry(2, 'employment-membership:candidacy:open', '2041-04-02', { worker: hugo, from: '2040-01-15', to: '2041-04-01', shares: 25 })]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { worker: ines, from: '2039-09-01', to: '2040-08-31', shares: 20, opened: '2039-09-01' },
    { worker: hugo, from: '2040-01-15', to: '2041-04-01', shares: 25, opened: '2041-04-02' },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [ines, hugo]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
