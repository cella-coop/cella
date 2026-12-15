// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the expense and file feats and
// this graft, in a transaction rolled back after: the log folded by
// expense-file's SQL folds and replayed by its evolve links the same
// receipts, row for row, a claim carrying one and a receipt attached
// later alike, a claim with none and another slice's entry linking
// nothing; evolve refuses a file attached twice, as the table's key does;
// replay starts from the links the founding carried. Run by `cella test
// slice expense-file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sofia = 'sofia@evolved.example'
const commit = (c: string) => ({ $commit: c.repeat(32) })

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sofia, date: `2041-04-${String(n).padStart(2, '0')}`, payload, v: versions })
const receipt = (file: string) => ({ file, blob: `bl-${file.slice(3)}`, class: 'expense-receipt', subject: sofia, type: 'application/pdf', size: 12, hash: commit('ab'), name: commit('cd') })

// The fixture log: a claim carrying its receipt, a claim with none, a
// receipt attached to it later, and another slice's entry.
const log: Entry[] = [
  entry(1, 'expense:expense:capture', { expense: 'ex-9301', member: sofia, label: commit('ef'), ...receipt('fi-9301') }),
  entry(2, 'expense:expense:capture', { expense: 'ex-9302', member: sofia, label: commit('ef'), file: null }),
  entry(3, 'expense-file:expense:attach', { expense: 'ex-9302', ...receipt('fi-9302') }),
  entry(4, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
]

// Folds each of expense-file's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const fn = e.op === 'expense:expense:capture' ? 'fold_capture' : e.op === 'expense-file:expense:attach' ? 'fold_attach' : null
    if (fn) {
      await db.query(`SELECT expense_file.${fn}($1)`, [{ ...e, cause: null }])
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

test('a log folded by the SQL folds and replayed by evolve links the same receipts, row for row', async () => {
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [{ expense: 'ex-9301', file: 'fi-9301' }, { expense: 'ex-9302', file: 'fi-9302' }])
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses a file attached twice, as the table\'s key does', () => {
  assert.throws(() => replay([...log, { ...log[2], n: 5 }]), /entry 5 attaches fi-9302 to ex-9302, and it is attached already/)
})

test('replay starts from the links the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'expense_file.receipt', rows: [{ circle, expense: 'ex-9401', file: 'fi-9401' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, entry(2, 'expense-file:expense:attach', { expense: 'ex-9401', ...receipt('fi-9402') })]
  const state = replay(logged)
  assert.deepEqual([...state.keys()], ['fi-9401', 'fi-9402'])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
