// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the project and timesheet feats
// and this graft, in a transaction rolled back after: the log folded by
// the timesheet feat's fold and project-timesheet's, as `cella.fold_log`
// runs them, and replayed by its evolve books the same entries to the
// same projects, row for row, a log naming no project and another
// slice's entry booking nothing; replay starts from the bookings the
// founding carried. Run by `cella test slice project-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const commitment = { $commit: 'ab'.repeat(32) }

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sacha, date: '2041-01-15', payload, v: versions })
const logged = (n: number, id: string, project?: string) =>
  entry(n, 'timesheet:entry:log', { entry: id, circle: 'ag', member: sacha, day: '2041-01-15', minutes: commitment, billable: true, note: commitment, ...(project ? { project } : {}) })

// Folds each log, the feat's fold then the graft's, as `cella.fold_log`
// runs them.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'timesheet:entry:log') {
      await db.query('SELECT timesheet.fold_log($1)', [{ ...e, cause: null }])
      await db.query('SELECT project_timesheet.fold_log($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('evolved-site', 'Evolved, site', '2041-01-02'), ('evolved-shop', 'Evolved, shop', '2041-01-02')`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve books the same entries, row for row', async () => {
  const log = [
    logged(1, '9301', 'evolved-site'),
    logged(2, '9302'),
    logged(3, '9303', 'evolved-shop'),
    entry(4, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [{ entry: '9301', project: 'evolved-site' }, { entry: '9303', project: 'evolved-shop' }])
  assert.deepEqual(await against(db, state, ['9301', '9302', '9303']), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the bookings the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  await db.query('SAVEPOINT carried')
  // The entries the carried bookings name, logged first, as the founding
  // carries them beside its bookings.
  await db.query('SELECT timesheet.fold_log($1)', [{ ...logged(1, '9401'), cause: null }])
  const carried = { tables: [{ table: 'project_timesheet.booking', rows: [{ circle, entry: 9401, project: 'evolved-site' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const later = [logged(2, '9402', 'evolved-shop')]
  const state = replay([founding, ...later])
  assert.deepEqual([...state.values()], [{ entry: '9401', project: 'evolved-site' }, { entry: '9402', project: 'evolved-shop' }])
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(later)
  assert.deepEqual(await against(db, state, ['9401', '9402']), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})

test('evolve refuses a second booking of an entry it holds, as the booking key does', () => {
  const once = evolve(new Map(), { type: 'booked', n: 1, entry: '9501', project: 'evolved-site' })
  assert.throws(() => evolve(once, { type: 'booked', n: 2, entry: '9501', project: 'evolved-shop' }), /books entry 9501 to evolved-shop, which is booked to evolved-site already/)
  assert.deepEqual([...once.values()], [{ entry: '9501', project: 'evolved-site' }])
})
