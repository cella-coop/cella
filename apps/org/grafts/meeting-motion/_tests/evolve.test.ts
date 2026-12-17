// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the meeting and motion feats and
// this graft, in a transaction rolled back after: the log folded by
// meeting-motion's SQL fold and replayed by its evolve gives the same
// tablings, row for row, an add naming no motion tabling nothing and
// another slice's entry reading nothing; evolve refuses an item tabled
// twice; replay starts from the tablings the founding carried. Run by
// `cella test slice meeting-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const malik = 'malik@evolved.example'
const meeting = 'evolving-2041-03-04'
let items: number[] = []

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: malik, date: '2041-03-01', payload, v: versions })
const added = (n: number, item: number, title: string, motion?: string) =>
  entry(n, 'meeting:item:add', { meeting, circle: 'evolving', item, pos: String(n), title, presenter: null, minutes: null, ...(motion ? { motion } : {}) })

// Folds each of meeting-motion's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'meeting:item:add') {
      await db.query('SELECT meeting_motion.fold_add($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('evolving', 'Evolving') ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
       ('m-2041-101', 'evolving', 'camille@evolved.example', 'Evolve the rate card', 'consent', 'consent', '2041-02-20', '2041-03-20'),
       ('m-2041-102', 'evolving', 'camille@evolved.example', 'Evolve the rules', 'consent', 'consent', '2041-02-20', '2041-03-20')`,
  )
  await db.query(`INSERT INTO meeting.meeting (id, circle, title, at) VALUES ($1, 'evolving', 'Evolving', '2041-03-04 10:00')`, [meeting])
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO meeting.item (meeting, pos, title) VALUES ($1, 1, 'Evolve the rate card'), ($1, 2, 'Other'), ($1, 3, 'Evolve the rules'), ($1, 4, 'Carried') RETURNING id::text AS id`,
    [meeting],
  )
  items = rows.map((r) => Number(r.id))
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same tablings, row for row, an add naming no motion tabling nothing', async () => {
  const [rate, other, rules] = items
  const log = [
    added(1, rate, 'Evolve the rate card', 'm-2041-101'),
    added(2, other, 'Other'),
    entry(3, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
    added(4, rules, '', 'm-2041-102'),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { item: rate, meeting, motion: 'm-2041-101' },
    { item: rules, meeting, motion: 'm-2041-102' },
  ])
  assert.deepEqual(await against(db, state, [meeting]), [])
  assert.throws(() => evolve(state, { type: 'tabled', n: 5, item: rate, meeting, motion: 'm-2041-102' }), /tables m-2041-101 already/)
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the tablings the founding carried', async () => {
  const [rate, , , kept] = items
  const carried = { tables: [{ table: 'meeting_motion.tabled', rows: [{ circle: 'evolving', item: kept, meeting, motion: 'm-2041-102' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, added(2, rate, 'Evolve the rate card', 'm-2041-101')]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { item: kept, meeting, motion: 'm-2041-102' },
    { item: rate, meeting, motion: 'm-2041-101' },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [meeting]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
