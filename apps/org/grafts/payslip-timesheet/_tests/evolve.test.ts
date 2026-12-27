// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the payslip and timesheet feats
// and this graft, in a transaction rolled back after: the log folded by
// payslip-timesheet's SQL fold and replayed by its evolve holds the same
// commitments to each payslip's minutes, a payslip timed by none left
// untimed and another slice's entry timing nothing; an erasure of a
// member's payroll takes theirs from both; and replay starts from the
// minutes the founding carried. Run by `cella test slice
// payslip-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const camille = 'camille@evolved.example'
const commit = (c: string) => ({ $commit: c.repeat(32) })
// A payslip's figures, each as its commitment, as the founding carries them.
const figures = (c: string) => Object.fromEntries(['gross', 'employee', 'employer', 'net'].map((f, i) => [f, commit(`${c}${i}`)]))

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sacha, date: '2041-02-02', payload, v: versions })

// Folds each of payslip-timesheet's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'payslip:run:generate') {
      await db.query('SELECT payslip_timesheet.fold_generate($1)', [{ ...e, cause: null }])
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

test('a log folded by the SQL fold and replayed by evolve holds the same commitments to each payslip\'s minutes', async () => {
  const log = [
    entry(7, 'payslip:run:generate', { month: '2041-01', minutes: 900, timed: [{ member: sacha, minutes: commit('ab') }, { member: camille, minutes: commit('cd') }] }),
    entry(8, 'payslip:run:generate', { month: '2041-02', minutes: 0, timed: [{ member: sacha, minutes: null }] }),
    entry(9, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { month: '2041-01', member: sacha, minutes: { commitment: 'ab'.repeat(32), n: 7 } },
    { month: '2041-01', member: camille, minutes: { commitment: 'cd'.repeat(32), n: 7 } },
  ])
  assert.deepEqual(await against(db, state), [])
  assert.deepEqual(await against(db, state, ['2041-01']), [])
  // An erasure of a member's payroll takes their minutes' commitments.
  const erasure = entry(10, 'person:person:erase', { $erasure: { subject: sacha, erased: ['payroll'] } })
  await db.query(`DELETE FROM cella.commitment WHERE field = 'payslip.payslip.minutes' AND subject = $1`, [sacha])
  const erased = replay([...log, erasure])
  assert.equal(erased.get(`2041-01~${sacha}`)?.minutes.commitment, null)
  assert.deepEqual(await against(db, erased), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the minutes the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = {
    tables: [
      { table: 'payslip.run', rows: [{ circle, month: '2040-12', generated: '2041-01-02', approved: null, approver: null, paid: null }] },
      {
        table: 'payslip.payslip',
        rows: [
          { circle, month: '2040-12', member: sacha, minutes: commit('ef'), currency: 'EUR', ...figures('1'), body: null },
          { circle, month: '2040-12', member: camille, minutes: null, currency: 'EUR', ...figures('2'), body: null },
        ],
      },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const state = replay([founding])
  assert.deepEqual([...state.values()], [{ month: '2040-12', member: sacha, minutes: { commitment: 'ef'.repeat(32), n: 1 } }])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
