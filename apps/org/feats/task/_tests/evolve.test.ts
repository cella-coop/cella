// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by task's SQL folds and replayed by
// its evolve gives the same tasks, row for row, each title as its
// commitment, which the fold applies; evolve refuses a move to done, as
// the table's CHECK refuses it, a create of a task there and an event on
// one not; replay starts from the tasks the founding carried, and an
// erasure of a task's profile data takes its title's commitment. Run by
// `cella test slice task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { evolve, replay, versions, type Entry, type Evolved } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const ids = ['t-9901', 't-9902', 't-9903', 't-9904']
const title = (c: string) => ({ $commit: c.repeat(32) })

const entry = (n: number, verb: string, task: string, date: string, payload: Record<string, unknown> = {}): Entry => ({
  n,
  op: `task:task:${verb}`,
  actor: sacha,
  date,
  payload: { task, ...payload },
  v: versions,
})
const create = (n: number, task: string, date: string, c: string, status = 'next', priority = 'normal', due: string | null = null) =>
  entry(n, 'create', task, date, { created: date, title: title(c), priority, due, status })

// The fixture log: four created; one moved, completed, completed again
// keeping its first day, and its priority raised; one completed and
// reopened, its due day cleared; one moved to review, its due day set;
// one left in the backlog. A body's save and a comment change no task's
// row.
const log = (): Entry[] => [
  create(1, 't-9901', '2041-03-01', 'a1'),
  create(2, 't-9902', '2041-03-01', 'a2', 'active', 'high', '2041-04-01'),
  create(3, 't-9903', '2041-03-02', 'a3'),
  create(4, 't-9904', '2041-03-02', 'a4', 'backlog', 'low'),
  entry(5, 'move', 't-9901', '2041-03-03', { status: 'active', completed: null }),
  entry(6, 'complete', 't-9901', '2041-03-04', { status: 'done', completed: '2041-03-04' }),
  { n: 7, op: 'task:body:save', actor: sacha, date: '2041-03-04', payload: { task: 't-9902', circle: 'ag', snapshot: '', contributors: [sacha] }, v: versions },
  entry(8, 'complete', 't-9902', '2041-03-05', { status: 'done', completed: '2041-03-05' }),
  entry(9, 'complete', 't-9901', '2041-03-06', { status: 'done', completed: '2041-03-04' }),
  entry(10, 'set', 't-9901', '2041-03-06', { priority: 'urgent' }),
  entry(11, 'move', 't-9902', '2041-03-07', { status: 'next', completed: null }),
  entry(12, 'set', 't-9902', '2041-03-07', { due: null }),
  entry(13, 'move', 't-9903', '2041-03-08', { status: 'review', completed: null }),
  entry(14, 'set', 't-9903', '2041-03-08', { due: '2041-05-01' }),
  { n: 15, op: 'task:comment:post', actor: sacha, date: '2041-03-09', payload: { task: 't-9903', comment: 15, text: 'Ready', mentions: [] }, v: versions },
]

// Folds each entry by task's own folds, as `cella.fold_log` does, but a
// body's save and a comment, which change no task's row.
async function fold(entries: Entry[]) {
  for (const e of entries.filter((x) => x.op.startsWith('task:task:'))) {
    await db.query(`SELECT task.fold_${e.op.split(':')[2]}($1)`, [{ ...e, cause: null }])
  }
}

// The tasks as `task.task` holds them, and the titles' commitments the
// fold applied, as evolve makes them.
async function folded(): Promise<Evolved[]> {
  const { rows } = await db.query<Evolved>(
    `SELECT t.id, json_build_object('commitment', encode(c.commitment, 'hex'), 'n', c.n::int) AS title, t.status, t.priority,
            t.due::text, t.created::text, t.completed::text
     FROM task.task t
     LEFT JOIN cella.commitment c ON c.field = 'task.task.title' AND c.subject = t.id
     WHERE t.id = ANY($1) ORDER BY t.id`,
    [ids],
  )
  return rows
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

test('a log folded by the SQL folds and replayed by evolve gives the same tasks, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ids)
  assert.deepEqual(
    ids.map((id) => [state.get(id)?.status, state.get(id)?.priority, state.get(id)?.due, state.get(id)?.completed]),
    [['done', 'urgent', null, '2041-03-04'], ['next', 'high', null, null], ['review', 'normal', '2041-05-01', null], ['backlog', 'low', null, null]],
  )
  assert.deepEqual(await folded(), ids.map((id) => state.get(id)))
})

test('evolve refuses a move to done, as the table\'s CHECK refuses it', async () => {
  assert.throws(() => replay([...log(), entry(16, 'move', 't-9904', '2041-03-10', { status: 'done' })]), /entry 16 moves t-9904 to done, which only a completion makes/)
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold([entry(16, 'move', 't-9904', '2041-03-10', { status: 'done' })]), /task_check|check constraint/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('evolve refuses a create of a task there, and an event on one not', () => {
  assert.throws(() => replay([create(1, 't-9905', '2041-03-01', 'b1'), create(2, 't-9905', '2041-03-02', 'b2')]), /entry 2 creates t-9905, which is already there/)
  assert.throws(() => evolve(null, { type: 'completed', n: 9, task: 't-9906', day: '2041-03-03' }), /entry 9 has t-9906 completed, which no create made/)
})

test('replay starts from the tasks the founding carried, and an erasure of a task\'s profile data takes its title\'s commitment', () => {
  const row = {
    circle: 'ag', id: 't-9907', title: title('c7'), status: 'active', priority: 'high', due: '2041-03-20', created: '2041-02-01',
    completed: null, body: null,
  }
  const founding: Entry = { n: 1, op: 'membership-motion:scope:found', actor: sacha, date: '2041-03-01', payload: { carried: { tables: [{ table: 'task.task', rows: [row] }] } }, v: versions }
  const erasure: Entry = { n: 3, op: 'person:person:forget', actor: sacha, date: '2041-03-03', payload: { $erasure: { subject: 't-9907', erased: ['profile'] } }, v: versions }
  const state = replay([founding, entry(2, 'complete', 't-9907', '2041-03-02'), erasure])
  const { body: _, circle: __, ...held } = row
  assert.deepEqual(state.get('t-9907'), { ...held, title: { commitment: null, n: 1 }, status: 'done', completed: '2041-03-02' })
})
