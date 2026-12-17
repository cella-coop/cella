// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by meeting's SQL folds and replayed
// by its evolve gives the same meetings and agenda items, row for row,
// each presenter as its commitment, which the fold applies; evolve
// refuses what the triggers refuse as the folds run, a schedule of a
// meeting there and an event on one not; replay starts from the meetings
// and items the founding carried, and an erasure of an item's profile
// data takes its presenter's commitment. Run by `cella test slice
// meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { evolve, replay, versions, type Entry, type Evolved } from '../shared/models/index.ts'

const db = new pg.Client()
const malik = 'malik@evolved.example'
const held = 'evolving-2041-03-04'
const cancelled = 'evolving-2041-03-11'
const ids = [held, cancelled]
const presenter = (c: string) => ({ $commit: c.repeat(32) })

const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: malik, date, payload, v: versions })
const added = (n: number, meeting: string, item: number, pos: string, title: string, c: string, minutes: number | null, named?: string) =>
  entry(n, 'meeting:item:add', '2041-03-01', { meeting, circle: 'evolving', item, pos, title, presenter: presenter(c), minutes, ...(named ? { named } : {}) })

// The fixture log: two meetings scheduled; one's agenda added to, an
// item titled by an extending graft (`named`), one moved and one
// removed, then held and minuted twice, keeping its first day; the
// other's given an item and cancelled. A body's save changes no row of
// these.
const log = (): Entry[] => [
  entry(1, 'meeting:meeting:schedule', '2041-03-01', { meeting: held, circle: 'evolving', at: '2041-03-04T10:00', title: 'Evolving', place: 'Studio', link: 'https://meet.example/e' }),
  entry(2, 'meeting:meeting:schedule', '2041-03-01', { meeting: cancelled, circle: 'evolving', at: '2041-03-11T10:00', title: 'Evolving', place: '', link: null }),
  added(3, held, 990101, '1', 'Pipeline', 'a1', 20),
  added(4, held, 990102, '2', '', 'a2', null, 'Rate card'),
  added(5, held, 990103, '3', 'Other', 'a3', 5),
  entry(6, 'meeting:item:move', '2041-03-02', { meeting: held, circle: 'evolving', item: 990102, pos: '0.5' }),
  entry(7, 'meeting:item:remove', '2041-03-02', { meeting: held, circle: 'evolving', item: 990103 }),
  entry(8, 'meeting:body:save', '2041-03-02', { meeting: held, circle: 'evolving', snapshot: '', contributors: [malik] }),
  entry(9, 'meeting:meeting:hold', '2041-03-04', { meeting: held, circle: 'evolving', status: 'held', settled: '2041-03-04' }),
  entry(10, 'meeting:meeting:minute', '2041-03-05', { meeting: held, circle: 'evolving', minuted: '2041-03-05' }),
  entry(11, 'meeting:meeting:minute', '2041-03-06', { meeting: held, circle: 'evolving', minuted: '2041-03-05' }),
  added(12, cancelled, 990104, '1', 'Staffing', 'a4', null),
  entry(13, 'meeting:meeting:cancel', '2041-03-08', { meeting: cancelled, circle: 'evolving', status: 'cancelled', settled: '2041-03-08' }),
]

// Folds each entry by meeting's own folds, as `cella.fold_log` does, but
// a body's save, which changes no row of these.
async function fold(entries: Entry[]) {
  for (const e of entries.filter((x) => x.op !== 'meeting:body:save')) {
    await db.query(`SELECT meeting.fold_${e.op.split(':')[2]}($1)`, [{ ...e, cause: null }])
  }
}

// The meetings as `meeting.meeting` holds them, each with its agenda as
// `meeting.item` does, and the presenters' commitments the fold applied,
// as evolve makes them.
async function folded(): Promise<Evolved[]> {
  const { rows } = await db.query<Evolved>(
    `SELECT m.id, m.circle, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.place, m.link, m.scheduled::text, m.status,
            m.settled::text, m.minuted::text,
            coalesce((SELECT json_agg(json_build_object('id', i.id, 'circle', i.circle, 'pos', i.pos, 'title', i.title,
                        'presenter', json_build_object('commitment', encode(c.commitment, 'hex'), 'n', c.n), 'minutes', i.minutes) ORDER BY i.pos, i.id)
                      FROM meeting.item i
                      LEFT JOIN cella.commitment c ON c.field = 'meeting.item.presenter' AND c.subject = i.id::text
                      WHERE i.meeting = m.id), '[]') AS agenda
     FROM meeting.meeting m WHERE m.id = ANY($1) ORDER BY m.id`,
    [ids],
  )
  return rows
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('evolving', 'Evolving') ON CONFLICT DO NOTHING`)
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same meetings and items, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ids)
  assert.deepEqual(
    state.get(held)?.agenda.map((i) => [i.id, i.pos, i.title]),
    [[990102, 0.5, 'Rate card'], [990101, 1, 'Pipeline']],
  )
  assert.deepEqual(
    ids.map((id) => [state.get(id)?.status, state.get(id)?.settled, state.get(id)?.minuted]),
    [['held', '2041-03-04', '2041-03-05'], ['cancelled', '2041-03-08', null]],
  )
  assert.deepEqual(state.get(held)?.struck, [{ id: 990103, presenter: { commitment: 'a3'.repeat(32), n: 5 } }], "a removed item keeps its presenter's commitment")
  const { rows } = await db.query(`SELECT subject, n::int FROM cella.commitment WHERE field = 'meeting.item.presenter' AND subject = '990103'`)
  assert.deepEqual(rows, [{ subject: '990103', n: 5 }], 'as the fold keeps it once its row is gone')
  assert.deepEqual(await folded(), ids.map((id) => { const { struck: _, ...m } = state.get(id)!; return m }))
})

test('evolve refuses what the triggers refuse: an agenda changed once held, a meeting settled twice and minutes for a cancelled one', async () => {
  for (const [late, says, fn] of [
    [added(14, held, 990105, '9', 'Late', 'b1', null), /its agenda is fixed/, 'fold_add'],
    [entry(14, 'meeting:meeting:hold', '2041-03-12', { meeting: cancelled }), new RegExp(`${cancelled}.*was cancelled on 2041-03-08`), 'fold_hold'],
    [entry(14, 'meeting:meeting:minute', '2041-03-12', { meeting: cancelled }), /was cancelled: it has no minutes/, 'fold_minute'],
  ] as const) {
    assert.throws(() => replay([...log(), late]), says)
    await db.query('SAVEPOINT refused')
    await assert.rejects(db.query(`SELECT meeting.${fn}($1)`, [{ ...late, cause: null }]), says)
    await db.query('ROLLBACK TO SAVEPOINT refused')
  }
})

test('evolve refuses a schedule of a meeting there, and an event on a meeting or an item not there', () => {
  const schedule = log()[0]
  assert.throws(() => replay([schedule, { ...schedule, n: 2 }]), new RegExp(`entry 2 schedules ${held}, which is already there`))
  assert.throws(() => evolve(null, { type: 'held', n: 9, meeting: 'nowhere-2041-03-03', day: '2041-03-03' }), /entry 9 has nowhere-2041-03-03 held, which no schedule made/)
  assert.throws(() => replay([schedule, entry(2, 'meeting:item:move', '2041-03-02', { meeting: held, item: 4, pos: '2' })]), /entry 2 has item 4 of .* moved, which no add put on its agenda/)
})

test('replay starts from the meetings and items the founding carried, and an erasure of an item\'s profile data takes its presenter\'s commitment', () => {
  const meeting = {
    id: 'carried-2041-02-01', circle: 'ag', title: 'Carried', at: '2041-02-01T10:00:00', place: 'Studio', link: null, scheduled: null,
    status: 'scheduled', settled: null, minuted: null, body: null,
  }
  const item = { circle: 'ag', id: 990201, meeting: meeting.id, pos: '1.5', title: 'Accounts', presenter: presenter('c1'), minutes: 30, ref: '990201' }
  const founding: Entry = {
    n: 1, op: 'membership-motion:scope:found', actor: malik, date: '2041-03-01',
    payload: { carried: { tables: [{ table: 'meeting.meeting', rows: [meeting] }, { table: 'meeting.item', rows: [item] }] } }, v: versions,
  }
  const erasure: Entry = { n: 3, op: 'person:person:forget', actor: malik, date: '2041-03-03', payload: { $erasure: { subject: '990201', erased: ['profile'] } }, v: versions }
  const state = replay([founding, entry(2, 'meeting:meeting:hold', '2041-03-02', { meeting: meeting.id }), erasure])
  assert.deepEqual(state.get(meeting.id), {
    id: meeting.id, circle: 'ag', title: 'Carried', at: '2041-02-01T10:00', place: 'Studio', link: null, scheduled: null,
    status: 'held', settled: '2041-03-02', minuted: null,
    agenda: [{ id: 990201, circle: 'ag', pos: 1.5, title: 'Accounts', presenter: { commitment: null, n: 1 }, minutes: 30 }],
    struck: [],
  })
})
