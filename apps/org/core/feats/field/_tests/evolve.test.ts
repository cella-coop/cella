// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding only the app's core, in a transaction rolled back
// after: the log folded by field's SQL folds and replayed by its evolve
// gives the same fields and fills, row for row, a value set, replaced and
// cleared; evolve refuses a define breaking what `field.field` holds, a
// field or a fill made twice and a fill of a field no define made, as the
// table's checks and keys refuse them; a define breaking what the table
// holds is refused before it writes, in `field.defines`' words; and
// replay starts from the fields and fills the founding carried, a value
// carried as its text. Run by `cella test slice field`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { said } from '@cella/org-models'
import { against } from '../server/drivers/pg/replay.ts'
import { breaks, event, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@evolved.example'
const yusuf = 'yusuf@evolved.example'

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = camille): Entry => ({ n, op, actor, date: '2041-02-03', payload, v: versions })
const define = (n: number, field: string, name: string, type: string, circle = 'web', actor = camille) =>
  entry(n, 'field:field:define', { field, circle, kind: 'tasks', name, type }, actor)
const fill = (n: number, filled: string, field: string, record: string, value: unknown, circle = 'web') =>
  entry(n, 'field:value:fill', { filled, field, record, circle, value })

// The fixture log: an estimate and a budget defined on Web's tasks, and a
// brief on Brand's by another member; an estimate set, replaced and
// cleared, a budget set and a brief written; and another feat's entry,
// which changes no field.
const log = (): Entry[] => [
  define(1, 'fd-9001', 'Estimate', 'number'),
  define(2, 'fd-9002', 'Budget', 'money'),
  define(3, 'fd-9003', 'Brief', 'text', 'brand', yusuf),
  fill(4, 'fv-9001', 'fd-9001', 'tasks/t-1001', 3),
  fill(5, 'fv-9002', 'fd-9001', 'tasks/t-1001', 5),
  fill(6, 'fv-9003', 'fd-9002', 'tasks/t-1001', { amount: 120000, currency: 'EUR' }),
  fill(7, 'fv-9004', 'fd-9001', 'tasks/t-1001', null),
  fill(8, 'fv-9005', 'fd-9003', 'tasks/t-1003', 'For print', 'brand'),
  entry(9, 'task:task:create', { task: 't-1009', title: 'Not a field' }),
]

// Folds each of field's entries by its fold, as `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'field:field:define') {
      await db.query('SELECT field.fold_define($1)', [e])
    } else if (e.op === 'field:value:fill') {
      await db.query('SELECT field.fold_fill($1)', [e])
    }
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

test('a log folded by the SQL folds and replayed by evolve gives the same fields and fills, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.fields.keys()], ['fd-9001', 'fd-9002', 'fd-9003'])
  assert.deepEqual([...state.values.values()].map((v) => v.value), [3, 5, { amount: 120000, currency: 'EUR' }, null, 'For print'])
  assert.deepEqual([state.fields.get('fd-9003')?.definer, state.fields.get('fd-9003')?.defined], [yusuf, '2041-02-03'])
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses what field.field and field.value refuse: a field broken, made twice, and a fill made twice or of no field', () => {
  assert.throws(() => replay([...log(), define(10, 'fd-9004', ' ', 'number')]), /entry 10 defines fd-9004 named " ", blank or longer than 80 characters/)
  assert.throws(() => replay([...log(), define(10, 'fd-9004', 'Share', 'percent')]), /entry 10 defines fd-9004 of the type "percent", not one of core's/)
  assert.throws(() => replay([...log(), define(10, 'fd-9001', 'Again', 'number')]), /entry 10 defines fd-9001, which is already there/)
  assert.throws(() => replay([...log(), fill(10, 'fv-9001', 'fd-9001', 'tasks/t-1001', 1)]), /entry 10 fills fv-9001, which is already there/)
  assert.throws(() => replay([...log(), fill(10, 'fv-9006', 'fd-9999', 'tasks/t-1001', 1)]), /entry 10 fills fd-9999, which no define made/)
})

test('a define breaking what field.field holds is refused before it writes, in field.defines\' words', () => {
  const made = (payload: Record<string, unknown>) => {
    const e = event(entry(0, 'field:field:define', { field: 'fd-9004', circle: 'web', kind: 'tasks', name: 'Estimate', type: 'number', ...payload }))
    assert.ok(e && e.type === 'defined')
    const broken = breaks(e.field)
    return broken && said(broken, e.field)
  }
  assert.equal(made({}), null)
  assert.equal(made({ circle: '' }), 'a field is defined in a circle. Name the circle whose records show it.')
  assert.equal(made({ kind: 'Tasks' }), 'a field is on a kind of records. Name it as a Ref does, tasks.')
  assert.equal(made({ name: 'x'.repeat(81) }), 'a field has a name of at most 80 characters. Give it one.')
  assert.match(made({ type: 'percent' }) ?? '', /^a field is of one of core's types/)
})

test('replay starts from the fields and fills the founding carried, a value carried as its text', async () => {
  // The founding carries a JSON value as its text (`cella.carry`).
  const fieldRow = { id: 'fd-0042', circle: 'web', kind: 'tasks', name: 'Estimate', type: 'number', definer: yusuf, defined: '2040-12-01' }
  const valueRows = [
    { id: 'fv-0042', field: 'fd-0042', record: 'tasks/t-1001', circle: 'web', value: '2' },
    { id: 'fv-0043', field: 'fd-0042', record: 'tasks/t-1002', circle: 'web', value: null },
  ]
  const founding = entry(1, 'membership-motion:scope:found', {
    carried: { tables: [{ table: 'field.field', rows: [fieldRow] }, { table: 'field.value', rows: valueRows }] },
  })
  const logged = [founding, fill(2, 'fv-0044', 'fd-0042', 'tasks/t-1002', 4)]
  const state = replay(logged)
  assert.deepEqual(state.fields.get('fd-0042'), fieldRow)
  assert.deepEqual([...state.values.values()].map((v) => [v.id, v.value]), [['fv-0042', 2], ['fv-0043', null], ['fv-0044', 4]])
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, then each of field's entries by its fold.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // fields or fills.
  await db.query('DELETE FROM field.value')
  await db.query('DELETE FROM field.field')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
