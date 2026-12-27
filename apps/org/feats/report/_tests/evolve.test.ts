// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by report's SQL fold and
// replayed by its evolve gives the same reports, row for row, their
// definitions as their entries keep them; a save again over one's own
// moves it and one over another's keeps it, as the fold does; evolve
// refuses a report under an id or a title its table's checks refuse;
// replay starts from the reports the founding carried, their definitions
// carried as their text, and an erasure takes nothing from a report, as
// the folds take nothing. Run by `cella test slice report`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const ana = 'ana@evolved.example'

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = sacha, date = '2041-02-03'): Entry => ({ n, op, actor, date, payload, v: versions })
// A definition whose keys are written in an order jsonb does not keep.
const definition = (view: string) => ({ from: { [view]: {} }, fields: ['month'], measures: { minutes: 'sum' }, chart: { by: 'month', value: 'minutes' } })
const save = (n: number, report: string, title: string, actor = sacha, date = '2041-02-03', caption?: string) =>
  entry(n, 'report:report:save', { report, title, ...(caption === undefined ? {} : { caption }), definition: definition('timesheet.entries') }, actor, date)
const body = (n: number, report: string) => entry(n, 'report:body:save-body', { report, snapshot: { $commit: '0'.repeat(64) } })

// The fixture log: Sacha's report saved, with no caption, then saved again
// over their own a day on; Ana's own; Ana's save under Sacha's id, which
// keeps Sacha's row; and a body's save, which changes no row.
const log = (): Entry[] => [
  save(1, 'evolved-hours', 'Hours'),
  save(2, 'evolved-hours', 'Hours worked', sacha, '2041-02-04', 'By month'),
  save(3, 'evolved-spend', 'Spend', ana, '2041-02-04', 'What we spent'),
  save(4, 'evolved-hours', 'Not hers', ana, '2041-02-05'),
  body(5, 'evolved-hours'),
]

// Folds each of report's saves by its fold, as `cella.fold_log` does,
// then each entry's erasures.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'report:report:save') {
      await db.query('SELECT report.fold_save($1)', [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same reports, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ['evolved-hours', 'evolved-spend'])
  const hours = state.get('evolved-hours')
  assert.deepEqual([hours?.title, hours?.caption, hours?.owner, hours?.saved], ['Hours worked', 'By month', sacha, '2041-02-04'])
  assert.equal(state.get('evolved-spend')?.owner, ana)
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses a report under an id or a title its table refuses', () => {
  assert.throws(() => replay([...log(), save(6, 'Evolved Hours', 'Hours')]), /entry 6 saves a report under "Evolved Hours"/)
  assert.throws(() => replay([...log(), save(6, 'evolved-empty', '')]), /entry 6 saves evolved-empty with an empty title/)
  const bare = save(6, 'evolved-bare', 'Bare')
  delete bare.payload.definition
  assert.throws(() => replay([...log(), bare]), /entry 6 saves evolved-bare with no definition/)
})

test('replay starts from the reports the founding carried, and an erasure takes nothing from a report, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const kept = definition('expense.expenses')
  // The founding carries a JSON value as its text (`cella.carry`).
  const row = { circle, id: 'carried-spend', title: 'Spend', caption: '', definition: JSON.stringify(kept), owner: ana, saved: '2040-12-01', body: null }
  const founding = entry(1, 'membership-motion:scope:found', { carried: { tables: [{ table: 'report.report', rows: [row] }] } })
  const erasure = entry(4, 'contact:contact:erase', { erasure: { $erasure: { subject: ana, erased: ['contact'], restricted: [] } } })
  const logged = [founding, save(2, 'carried-hours', 'Hours', ana), save(3, 'carried-spend', 'Spend again', ana, '2041-02-04'), erasure]
  const state = replay(logged)
  assert.deepEqual(state.get('carried-spend'), { id: 'carried-spend', title: 'Spend again', caption: '', definition: definition('timesheet.entries'), owner: ana, saved: '2041-02-04' })
  assert.equal(state.get('carried-hours')?.owner, ana)
  assert.deepEqual(replay([founding]).get('carried-spend')?.definition, kept)
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each of report's saves by its fold, then each entry's erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // reports.
  await db.query('DELETE FROM report.report')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
