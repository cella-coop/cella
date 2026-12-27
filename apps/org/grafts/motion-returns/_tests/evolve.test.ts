// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the motion and returns feats and
// this graft, in a transaction rolled back after: a log of proposals,
// their motions and actions written as the motion feat's fold writes
// them, folded by motion-returns' fold and replayed by its evolve gives
// what `motion_returns.approval` reads, row for row, a draft moved twice
// by one motion counted twice and an action naming no distribution
// refused by both; replay starts from the actions the founding carried.
// Run by `cella test slice motion-returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'camille@evolved.example', date: '2041-04-01', payload, v: versions })

const proposal = (n: number, motion: string, actions: { kind: string; args: Record<string, unknown> }[]) =>
  entry(n, 'motion:motion:propose', { motion, circle: 'ag', procedure: 'consent', ballot: 'open', deadline: '2041-04-15', actions })

const decided = (id: string, day: string) =>
  db.query(`INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ($1, 'ag', 'camille@evolved.example', 'Split', 'consent', 'consent', $2, '2041-04-15')`, [id, day])

// Folds each proposal: its motion and actions as the motion feat's fold
// writes them, then motion-returns' own fold, as `cella.fold_log` runs
// them in tree order.
async function fold(entries: Entry[]) {
  for (const e of entries.filter((e) => e.op === 'motion:motion:propose')) {
    const p = e.payload as { motion: string; actions: { kind: string; args: object }[] }
    await decided(p.motion, e.date)
    for (const [i, a] of p.actions.entries()) {
      await db.query('INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, $2, $3, $4)', [p.motion, i + 1, a.kind, a.args])
    }
    await db.query('SELECT motion_returns.fold_propose($1)', [{ ...e, cause: null }])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO returns.distribution (id, year, surplus, basis) VALUES ('2039', 2039, cella.amount(100000), 'salary'), ('2040', 2040, cella.amount(90000), 'salary')`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the folds and replayed by evolve gives what approval reads, row for row', async () => {
  const log = [
    proposal(1, 'm-9301', [{ kind: 'end', args: { policy: 'evolved/1' } }, { kind: 'distribution', args: { distribution: '2039' } }]),
    proposal(2, 'm-9302', [{ kind: 'distribution', args: { distribution: '2039' } }, { kind: 'distribution', args: { distribution: '2039' } }]),
    proposal(3, 'm-9303', [{ kind: 'end', args: { policy: 'evolved/1' } }]),
    entry(4, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { motion: 'm-9301', n: 2, distribution: '2039' },
    { motion: 'm-9302', n: 1, distribution: '2039' },
    { motion: 'm-9302', n: 2, distribution: '2039' },
  ])
  assert.deepEqual(await against(db, state, ['m-9301', 'm-9302', 'm-9303']), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('an action to approve naming no distribution is refused by the fold and by evolve', async () => {
  const log = [proposal(1, 'm-9304', [{ kind: 'distribution', args: {} }])]
  assert.throws(() => replay(log), /entry 1 proposes m-9304, whose action 1 names no distribution to approve/)
  await db.query('SAVEPOINT unnamed')
  await assert.rejects(fold(log), /no distribution is named to approve/)
  await db.query('ROLLBACK TO SAVEPOINT unnamed')
})

test('replay starts from the actions the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  await db.query('SAVEPOINT carried')
  await decided('m-9401', '2041-03-01')
  const carried = { tables: [{ table: 'motion.action', rows: [{ circle, motion: 'm-9401', n: 1, kind: 'distribution', args: { distribution: '2040' } }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, proposal(2, 'm-9402', [{ kind: 'distribution', args: { distribution: '2040' } }])]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { motion: 'm-9401', n: 1, distribution: '2040' },
    { motion: 'm-9402', n: 1, distribution: '2040' },
  ])
  await db.query('INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, $2, $3, $4)', ['m-9401', 1, 'distribution', { distribution: '2040' }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, ['m-9401', 'm-9402']), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
