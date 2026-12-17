// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the document and meeting feats
// and this graft, in a transaction rolled back after: the log folded by
// document-meeting's SQL fold and replayed by its evolve gives the same
// minutes, row for row, a minute carrying no creation keeping nothing and
// another slice's entry reading nothing; evolve refuses a second set of
// minutes for one meeting; replay starts from the minutes the founding
// carried. Run by `cella test slice document-meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const malik = 'malik@evolved.example'
const [first, second, third] = ['evolving-2041-03-04', 'evolving-2041-03-11', 'evolving-2041-03-18']

const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: malik, date, payload, v: versions })
const created = (meeting: string) => ({ document: `minutes-${meeting}`, title: `Minutes, ${meeting}`, circle: 'evolving' })

// Folds each of document-meeting's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'meeting:meeting:minute') {
      await db.query('SELECT document_meeting.fold_minute($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('evolving', 'Evolving') ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO meeting.meeting (id, circle, title, at) VALUES ($1, 'evolving', 'Evolving', '2041-03-04 10:00'), ($2, 'evolving', 'Evolving', '2041-03-11 10:00'), ($3, 'evolving', 'Evolving', '2041-03-18 10:00')`,
    [first, second, third],
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same minutes, row for row, a minute begun again keeping nothing', async () => {
  const log = [
    entry(1, 'meeting:meeting:minute', '2041-03-04', { meeting: first, circle: 'evolving', minuted: '2041-03-04', document: `minutes-${first}`, created: created(first) }),
    entry(2, 'meeting:meeting:minute', '2041-03-05', { meeting: first, circle: 'evolving', minuted: '2041-03-04', document: `minutes-${first}`, created: null }),
    entry(3, 'meeting:meeting:minute', '2041-03-11', { meeting: second, circle: 'evolving', minuted: '2041-03-11', document: `minutes-${second}`, created: created(second) }),
    entry(4, 'contact:contact:update', '2041-03-12', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { meeting: first, document: `minutes-${first}` },
    { meeting: second, document: `minutes-${second}` },
  ])
  assert.deepEqual(await against(db, state, [first, second]), [])
  assert.throws(() => evolve(state, { type: 'kept', n: 5, meeting: first, document: 'minutes-other' }), /keeps them in minutes-evolving-2041-03-04 already/)
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the minutes the founding carried', async () => {
  await db.query(`INSERT INTO document.document (id, title, circle) VALUES ($1, 'Minutes', 'evolving')`, [`minutes-${first}`])
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'document_meeting.minutes', rows: [{ circle, meeting: first, document: `minutes-${first}` }] }] }
  const founding = entry(1, 'membership-motion:scope:found', '2041-03-01', { carried })
  const logged = [
    founding,
    entry(2, 'meeting:meeting:minute', '2041-03-18', { meeting: third, circle: 'evolving', minuted: '2041-03-18', document: `minutes-${third}`, created: created(third) }),
  ]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { meeting: first, document: `minutes-${first}` },
    { meeting: third, document: `minutes-${third}` },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [first, third]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
