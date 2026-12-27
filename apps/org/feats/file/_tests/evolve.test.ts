// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by file's SQL folds and
// replayed by its evolve gives the same files, row for row, the coop's
// own with its name and bytes and a personal file's name and bytes as the
// commitments the fold applies, a file an attaching graft's entry stores
// among them; evolve refuses a file stored twice, one of a class no part
// keeps and a personal file's name kept plain, as the folds refuse them;
// replay starts from the files the founding carried, and an erasure of a
// subject's class takes the commitments of their files of that class, as
// the folds do. Run by `cella test slice file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@evolved.example'
const ana = 'ana@evolved.example'
const commit = (c: string) => ({ $commit: c.repeat(64) })
// BLAKE3's reference vector for `abc`.
const abc = '6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85'

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = camille): Entry => ({ n, op, actor, date: `2041-03-${String(n).padStart(2, '0')}`, payload, v: versions })

// The store an attaching graft's entry carries, as its fold hands it to
// `file.fold_storing`: the whole payload, a claim's only where it names a
// receipt.
const grafts = new Set(['expense-file:expense:attach', 'employment-file:worker:attach', 'file-membership:member:attach'])
const storing = (e: Entry) =>
  grafts.has(e.op) || (e.op === 'expense:expense:capture' && typeof e.payload.file === 'string') ? e.payload : null

// The fixture log: a file of the coop's own uploaded; a receipt attached
// to Ana's expense; a record attached to Camille's membership; a claim
// with no receipt and another feat's entry, which store none.
const log: Entry[] = [
  entry(1, 'file:file:upload', { file: 'fi-9101', blob: 'bl-9101', class: 'none', subject: null, type: 'text/plain', size: 3, hash: abc, name: 'statutes.txt', bytes: 'YWJj' }),
  entry(2, 'expense-file:expense:attach', {
    expense: 'ex-9101', file: 'fi-9102', blob: 'bl-9102', class: 'expense-receipt', subject: ana, type: 'application/pdf', size: 4, hash: commit('a'), name: commit('b'),
  }, ana),
  entry(3, 'file-membership:member:attach', {
    member: camille, file: 'fi-9103', blob: 'bl-9103', class: 'profile', subject: camille, type: 'application/pdf', size: 5, hash: commit('c'), name: commit('d'),
  }),
  entry(4, 'expense:expense:capture', { expense: 'ex-9102', file: null }, ana),
  entry(5, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
]

// Folds each of file's entries by its own fold, as `cella.fold_log` does,
// a graft's store by `file.fold_storing`, as the graft's fold calls it,
// then each entry's erasures.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'file:file:upload') {
      await db.query('SELECT file.fold_upload($1)', [{ ...e, cause: null }])
    }
    const stored = storing(e)
    if (stored) {
      await db.query('SELECT file.fold_storing($1, $2, $3, $4)', [e.n, e.actor, e.date, stored])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await fold(log)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same files, row for row, a personal file\'s name and bytes as the fold committed them', async () => {
  const state = replay(log, storing)
  assert.deepEqual([...state.keys()], ['fi-9101', 'fi-9102', 'fi-9103'])
  assert.deepEqual(state.get('fi-9101'), {
    id: 'fi-9101', blob: 'bl-9101', class: 'none', subject: null, name: 'statutes.txt', type: 'text/plain', size: 3, bytes: '616263', uploader: camille, uploaded: '2041-03-01',
  })
  assert.deepEqual(state.get('fi-9102')?.bytes, { commitment: 'a'.repeat(64), n: 2 })
  assert.deepEqual(state.get('fi-9102')?.uploader, ana)
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses a file stored twice, one of a class no part keeps and a personal file\'s name kept plain', () => {
  assert.throws(() => replay([...log, { ...log[0], n: 6 }], storing), /entry 6 stores fi-9101, which is already there/)
  assert.throws(
    () => evolve(new Map(), { type: 'stored', n: 7, actor: ana, date: '2041-03-07', p: { file: 'fi-9107', blob: 'bl-9107', class: 'secret', type: 'text/plain', size: 1 } }),
    /entry 7 stores fi-9107 of class secret, which no part keeps/,
  )
  assert.throws(
    () => evolve(new Map(), {
      type: 'stored', n: 8, actor: ana, date: '2041-03-08', p: { file: 'fi-9108', blob: 'bl-9108', class: 'payroll', subject: ana, type: 'text/plain', size: 1, hash: commit('e'), name: 'contract.pdf' },
    }),
    /entry 8 keeps the name of fi-9108 as "contract.pdf", not as its commitment/,
  )
})

test('replay starts from the files the founding carried, and an erasure of a subject\'s class takes the commitments of their files of it, as the folds do', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const blobRow = { subject: null, uploader: camille, uploaded: '2041-02-01' }
  const fileRow = { circle, body: null, uploader: camille }
  const rows = {
    'blob.contract': [],
    'blob.receipt': [{ ...blobRow, id: 'bl-9202', class: 'expense-receipt', subject: ana, name: commit('e'), type: 'application/pdf', size: 3, bytes: commit('f') }],
    'blob.record': [],
    'blob.shared': [{ ...blobRow, id: 'bl-9201', class: 'none', name: 'carried.txt', type: 'text/plain', size: 3, bytes: '\\x616263' }],
    'file.file': [
      { ...fileRow, id: 'fi-9201', blob: 'bl-9201', class: 'none', subject: null },
      { ...fileRow, id: 'fi-9202', blob: 'bl-9202', class: 'expense-receipt', subject: ana },
    ],
  }
  const carried = { tables: Object.entries(rows).map(([table, r]) => ({ table, rows: r })) }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [
    founding,
    entry(2, 'expense:expense:capture', {
      expense: 'ex-9201', file: 'fi-9203', blob: 'bl-9203', class: 'expense-receipt', subject: ana, type: 'image/png', size: 6, hash: commit('1'), name: commit('2'),
    }, ana),
    entry(3, 'file-membership:member:attach', {
      member: ana, file: 'fi-9204', blob: 'bl-9204', class: 'profile', subject: ana, type: 'application/pdf', size: 7, hash: commit('3'), name: commit('4'),
    }, ana),
    entry(4, 'membership:member:erase', { erasure: { $erasure: { subject: ana, erased: ['expense-receipt'], restricted: [] } } }),
  ]
  const state = replay(logged, storing)
  assert.deepEqual([...state.keys()].sort(), ['fi-9201', 'fi-9202', 'fi-9203', 'fi-9204'])
  assert.deepEqual(state.get('fi-9201')?.bytes, '616263')
  assert.deepEqual(
    [...state.values()].filter((f) => f.class !== 'none').map((f) => [f.id, f.name, f.bytes]),
    [
      ['fi-9202', { commitment: null, n: 1 }, { commitment: null, n: 1 }],
      ['fi-9203', { commitment: null, n: 2 }, { commitment: null, n: 2 }],
      ['fi-9204', { commitment: '4'.repeat(64), n: 3 }, { commitment: '3'.repeat(64), n: 3 }],
    ],
  )
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, in place of every part's, each graft's store by
  // `file.fold_storing`, then each entry's erasures.
  await db.query('SAVEPOINT carried')
  await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'blob.%'`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
