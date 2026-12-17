// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the meeting and membership feats
// and this graft, in a transaction rolled back after: the log folded by
// meeting-membership's SQL folds and replayed by its evolve gives the
// same marks, row for row, a member's own mark and the minutes' keeper's
// record alike, the last winning, and another slice's entry reading
// nothing; replay starts from the marks the founding carried. Run by
// `cella test slice meeting-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const [sacha, ines, camille] = ['sacha@evolved.example', 'ines@evolved.example', 'camille@evolved.example']
const [first, second] = ['evolving-2041-03-04', 'evolving-2041-03-11']

const entry = (n: number, op: string, actor: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor, date, payload, v: versions })
const marked = (n: number, actor: string, date: string, meeting: string, member: string, status: string) =>
  entry(n, 'meeting-membership:attendance:mark', actor, date, { meeting, member, status, circle: 'evolving' })
const recorded = (n: number, actor: string, date: string, meeting: string, member: string, status: string) =>
  entry(n, 'meeting-membership:attendance:record', actor, date, { meeting, member, status, circle: 'evolving' })

// Folds each of meeting-membership's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const fn = { 'meeting-membership:attendance:mark': 'fold_mark', 'meeting-membership:attendance:record': 'fold_record' }[e.op]
    if (fn) {
      await db.query(`SELECT meeting_membership.${fn}($1)`, [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('evolving', 'Evolving') ON CONFLICT DO NOTHING`)
  for (const [address, name] of [[sacha, 'Sacha Evolved'], [ines, 'Inès Evolved']]) {
    await db.query(
      `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, $2) ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2020-01-02', 1)`,
      [address, name],
    )
  }
  await db.query(
    `INSERT INTO meeting.meeting (id, circle, title, at) VALUES ($1, 'evolving', 'Evolving', '2041-03-04 10:00'), ($2, 'evolving', 'Evolving', '2041-03-11 10:00')`,
    [first, second],
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same marks, row for row, the last winning', async () => {
  const log = [
    marked(1, sacha, '2041-03-01', first, sacha, 'excused'),
    recorded(2, camille, '2041-03-04', first, sacha, 'present'),
    marked(3, ines, '2041-03-04', first, ines, 'absent'),
    entry(4, 'contact:contact:update', camille, '2041-03-05', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
    recorded(5, camille, '2041-03-10', second, ines, 'present'),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { meeting: first, member: sacha, status: 'present', marked: '2041-03-04', by: camille },
    { meeting: first, member: ines, status: 'absent', marked: '2041-03-04', by: ines },
    { meeting: second, member: ines, status: 'present', marked: '2041-03-10', by: camille },
  ])
  assert.deepEqual(await against(db, state, [first, second]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the marks the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'meeting_membership.attendance', rows: [{ circle, meeting: first, member: sacha, status: 'excused', marked: '2041-02-28', by: sacha }] }] }
  const founding = entry(1, 'membership-motion:scope:found', camille, '2041-03-01', { carried })
  const logged = [founding, marked(2, ines, '2041-03-02', first, ines, 'present')]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { meeting: first, member: sacha, status: 'excused', marked: '2041-02-28', by: sacha },
    { meeting: first, member: ines, status: 'present', marked: '2041-03-02', by: ines },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [first]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
