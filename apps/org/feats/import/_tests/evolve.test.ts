// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by import's SQL fold and
// replayed by its evolve gives the same runs, row for row, their lines
// as their entries keep them; evolve refuses a run recorded twice and
// one whose counts do not add up to its lines, as the key and the table
// refuse them; replay starts from the runs the founding carried, their
// lines carried as their text, and an erasure takes nothing from a run,
// as the folds take nothing. Run by `cella test slice import`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const ana = 'ana@evolved.example'

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = sacha): Entry => ({ n, op, actor, date: '2041-02-03', payload, v: versions })
const settled = (line: number, label: string, n: number) => ({ line, label, op: 'project:project:create', state: 'settled', entry: n })
const refused = (line: number, label: string) => ({ line, label, op: 'project:project:create', state: 'refused', reason: `a project ${label} exists already` })
const record = (n: number, run: string, lines: Record<string, unknown>[], dry = false, actor = sacha) =>
  entry(
    n,
    'import:run:record',
    {
      run,
      kind: 'projects',
      name: 'projects.csv',
      dry,
      settled: lines.filter((l) => l.state === 'settled').length,
      refused: lines.filter((l) => l.state !== 'settled').length,
      lines,
    },
    actor,
  )
const save = (n: number, run: string) => entry(n, 'import:body:save', { import: run, snapshot: { $commit: '0'.repeat(64) } })

// The fixture log: a dry run of two lines, one refused; the import that
// followed, by another member; a run of no lines; and a body's save,
// which changes no row.
const log = (): Entry[] => [
  record(1, 'im-9001', [settled(2, 'evolved-site', 0), refused(3, 'evolved-shop')], true),
  record(2, 'im-9002', [settled(2, 'evolved-site', 2)], false, ana),
  record(3, 'im-9003', []),
  save(4, 'im-9002'),
]

// Folds each of import's records by its fold, as `cella.fold_log` does,
// then each entry's erasures.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'import:run:record') {
      await db.query('SELECT import.fold_record($1)', [{ ...e, cause: null }])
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

test('a log folded by the SQL fold and replayed by evolve gives the same runs, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ['im-9001', 'im-9002', 'im-9003'])
  const dry = state.get('im-9001')
  assert.deepEqual([dry?.dry, dry?.settled, dry?.refused, dry?.lines.length], [true, 1, 1, 2])
  assert.equal(state.get('im-9002')?.actor, ana)
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses a run recorded twice and one whose counts do not add up to its lines', () => {
  assert.throws(() => replay([...log(), record(5, 'im-9001', [])]), /entry 5 records im-9001, which is already there/)
  const uneven = record(5, 'im-9004', [settled(2, 'evolved-site', 2)])
  uneven.payload.refused = 1
  assert.throws(() => replay([...log(), uneven]), /entry 5 records im-9004 with 1 settled and 1 refused of 1 lines/)
})

test('replay starts from the runs the founding carried, and an erasure takes nothing from a run, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const lines = [settled(2, 'carried-site', 0)]
  // The founding carries a JSON value as its text (`cella.carry`).
  const row = {
    circle, id: 'im-0042', kind: 'projects', name: 'projects.csv', actor: ana, day: '2040-12-01', dry: false, settled: 1, refused: 0,
    lines: JSON.stringify(lines), body: null,
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried: { tables: [{ table: 'import.run', rows: [row] }] } })
  const erasure = entry(3, 'contact:contact:erase', { erasure: { $erasure: { subject: ana, erased: ['contact'], restricted: [] } } })
  const logged = [founding, record(2, 'im-0043', [refused(2, 'carried-site')], true, ana), erasure]
  const state = replay(logged)
  const { circle: _, body: __, ...held } = row
  assert.deepEqual(state.get('im-0042'), { ...held, lines })
  assert.equal(state.get('im-0043')?.actor, ana)
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each of import's records by its fold, then each entry's
  // erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // runs.
  await db.query('DELETE FROM import.run')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
