// The tasks alone, on a database holding only the app's core and this
// feat: tasks number in order, a task is done exactly when it has its
// day, and each field is its own register; and its handlers write what
// evolve leaves, refusing a move to done and a task not there before the
// append, and an append over a task moved since its load; and a body is
// saved only by whoever reads the task. Run by `cella test slice task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { actions, replay, type Created, type Entry, type Moved } from '../shared/models/index.ts'
import { complete, create, move, set } from '../server/handlers/task.ts'
import { postgres } from '../server/drivers/pg/tasks.ts'
import type { OpenTasks } from '../server/ports/index.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'membership_task', 'project', 'project_task')`)
  assert.deepEqual(rows, [])
})

test('tasks number in order, next and of normal priority unless said', async () => {
  const made = []
  for (const title of ['Order colour proofs', 'Press check at the printer']) {
    const { rows } = await db.query(`INSERT INTO task.task (title, created) VALUES ($1, '2026-10-12') RETURNING id, status, priority`, [title])
    made.push(rows[0])
  }
  assert.deepEqual(made, [
    { id: 't-1', status: 'next', priority: 'normal' },
    { id: 't-2', status: 'next', priority: 'normal' },
  ])
})

test('a task is done exactly when it has its completion day', async () => {
  for (const sql of [
    `UPDATE task.task SET status = 'done' WHERE id = 't-1'`,
    `UPDATE task.task SET completed = '2026-10-20' WHERE id = 't-1'`,
  ]) {
    await db.query('BEGIN')
    await assert.rejects(db.query(sql), /task_check/)
    await db.query('ROLLBACK')
  }
  await db.query(`UPDATE task.task SET status = 'done', completed = '2026-10-20' WHERE id = 't-1'`)
})

test('a status and a priority are known ones', async () => {
  for (const sql of [`UPDATE task.task SET status = 'blocked' WHERE id = 't-2'`, `UPDATE task.task SET priority = 'asap' WHERE id = 't-2'`]) {
    await db.query('BEGIN')
    await assert.rejects(db.query(sql), /violates check constraint/)
    await db.query('ROLLBACK')
  }
})

test('each field is its own register: a move and a reprioritising both stand', async () => {
  await db.query(`UPDATE task.task SET status = 'active' WHERE id = 't-2'`)
  await db.query(`UPDATE task.task SET priority = 'high' WHERE id = 't-2'`)
  const { rows } = await db.query(`SELECT status, priority FROM task.task WHERE id = 't-2'`)
  assert.deepEqual(rows[0], { status: 'active', priority: 'high' })
})

test('a change of priority or due is a write of its own, needing the power a move needs', async () => {
  const { rows } = await db.query(`SELECT op, power FROM cella.power WHERE op IN ('task:task:move', 'task:task:set') ORDER BY op`)
  assert.deepEqual(rows, [
    { op: 'task:task:move', power: 'edit-task' },
    { op: 'task:task:set', power: 'edit-task' },
  ])
})

// The handlers, each a write signed by a member who holds edit-task in
// the root: a creation, a move, a change and a completion write the task
// evolve leaves, which its entries replay to, row for row; a change of
// one register leaves another a write between its load and its append
// set; a move to done and a write over a task not there are refused
// before the append, and an append over a task another write moved since
// its load is refused.
const scope = 'handlers.example'
const editor = 'editor@handlers.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: OpenTasks = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

// A command called with one item, answering its write's outcome.
const once = <I, T>(command: (items: I[], deps: Deps, open: OpenTasks) => Promise<Called<T>>, input: I, deps: Deps, open: OpenTasks) => single(command, open)(input, deps)

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The log's settled entries, in order, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

const row = async (id: string) =>
  (
    await db.query(
      `SELECT id, title, status, priority, to_char(due, 'YYYY-MM-DD') AS due,
         to_char(created, 'YYYY-MM-DD') AS created, to_char(completed, 'YYYY-MM-DD') AS completed
       FROM task.task WHERE id = $1`,
      [id],
    )
  ).rows[0]

test('the handlers sign in as a member holding edit-task in the root, which enables task', async () => {
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Editor')`, [editor])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(editor, 'laptop')).key, editor])
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-staff', $1, 'Staff')`, [root])
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-staff', $1, 'edit-task', 'm-test/edit-task', '2025-01-01')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-staff')`, [root, editor])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'task')`, [root])
})

test('each handler writes the task evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Created>(await once(create, { title: 'Proof the catalogue', due: '2026-11-02' }, as(editor), open))
  assert.equal(made.created, '2026-10-24')
  settledOf(await once(move, { task: made.task, status: 'active' }, as(editor), open))
  settledOf(await once(set, { task: made.task, priority: 'high' }, as(editor), open))
  const done = settledOf<Moved>(await once(complete, { task: made.task }, as(editor), open))
  assert.deepEqual(done, { task: made.task, circle: made.circle, status: 'done', completed: '2026-10-24' })
  const evolved = replay(await logged()).get(made.task)
  assert.ok(evolved?.title.commitment, 'the entry commits to the title')
  assert.deepEqual({ ...evolved, title: 'Proof the catalogue' }, await row(made.task))
})

test('a change of one register leaves another a write between its load and its append set', async () => {
  const made = settledOf<Created>(await once(create, { title: 'Book the press' }, as(editor), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE task.task SET priority = 'urgent' WHERE id = $1`, [made.task]))
  settledOf(await once(set, { task: made.task, due: '2026-11-09' }, as(editor), open))
  assert.deepEqual(await db.query('SELECT priority, to_char(due, \'YYYY-MM-DD\') AS due FROM task.task WHERE id = $1', [made.task]).then((r) => r.rows[0]), {
    priority: 'urgent',
    due: '2026-11-09',
  })
})

test('a move to done and a write over a task not there are refused before the append', async () => {
  const { open, seen } = counted()
  const made = settledOf<Created>(await once(create, { title: 'Order paper' }, as(editor), open))
  seen.appends = 0
  assert.equal(reason(await once(move, { task: made.task, status: 'done' as 'next' }, as(editor), open)), `${made.task} is made done by its completion, never a move`)
  assert.equal(reason(await once(complete, { task: 't-9999' }, as(editor), open)), 'no task t-9999')
  assert.equal(reason(await once(set, { task: 't-9999', priority: 'low' }, as(editor), open)), 'no task t-9999')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('an append over a task another write moved since its load is refused', async () => {
  const made = settledOf<Created>(await once(create, { title: 'Collect the proofs' }, as(editor), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE task.task SET status = 'review' WHERE id = $1`, [made.task]))
  assert.equal(reason(await once(move, { task: made.task, status: 'active' }, as(editor), open)), `${made.task} moved on since it was read`)
  assert.equal((await row(made.task)).status, 'review', 'the other write stands')
})

// A call of several items is one entry, signed once (architecture/record-changes.md,
// "Plural calls"): each of task's register writes stands alone, so each
// item that stands applies and each refused one is named by its place.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)

test('a call of several moves is one entry, applying each item that stands and naming each refused one by its place', async () => {
  const made = await create([{ title: 'Fold the leaflets' }, { title: 'Stamp the leaflets' }], as(editor), postgres)
  assert.equal(made.applied.length, 2, JSON.stringify(made.refused))
  const [a, b] = made.applied.map((m) => m.task)
  const before = await entries()
  const out = await move([{ task: a, status: 'active' }, { task: 't-9999', status: 'active' }, { task: b, status: 'review' }], as(editor), postgres)
  assert.deepEqual(out.applied.map((m) => [m.task, m.status]), [[a, 'active'], [b, 'review']])
  assert.deepEqual(out.refused, [{ item: 1, reason: 'no task t-9999', fix: null }])
  assert.equal(await entries(), before + 1, 'the call is one entry')
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 3, 'the entry holds every item in its place')
  const evolved = replay(await logged())
  assert.deepEqual([evolved.get(a)?.status, evolved.get(b)?.status], ['active', 'review'], 'both replay from the call\'s entry')
  assert.deepEqual([(await row(a)).status, (await row(b)).status], ['active', 'review'])
})

test('a call where nothing applied is no entry', async () => {
  const before = await entries()
  const out = await complete([{ task: 't-9998' }, { task: 't-9999' }], as(editor), postgres)
  assert.deepEqual(out, {
    applied: [],
    refused: [
      { item: 0, reason: 'no task t-9998', fix: null },
      { item: 1, reason: 'no task t-9999', fix: null },
    ],
    entry: null,
  })
  assert.equal(await entries(), before)
})

test('each command declares whether a call is atomic, and none leaves it to its caller', () => {
  for (const op of ['task:task:create', 'task:task:move', 'task:task:complete', 'task:task:set', 'task:comment:post', 'task:comment:resolve', 'task:comment:react'] as const) {
    assert.equal(atomic(actions[op]), false, `${op} stands item by item`)
  }
  assert.equal(atomic(actions['task:body:save']), true)
  assert.throws(() => atomic(actions['task:task:move'], true), /declares atomic false, not its caller's choice/)
})

test('a task\'s body is saved by whoever reads the task, never by one who discusses in its circle alone', async () => {
  const legible = async (actor: string, task: string) => {
    await db.query('BEGIN')
    try {
      await db.query(`SELECT set_config('cella.actor', $1, true), set_config('cella.writing', 'on', true)`, [actor])
      await db.query('SET LOCAL ROLE cella_guards')
      return (await db.query<{ r: string | null }>('SELECT task.legible($1) AS r', [{ task }])).rows[0].r
    } finally {
      await db.query('ROLLBACK')
    }
  }
  const { rows } = await db.query<{ id: string }>(`INSERT INTO task.task (title, created) VALUES ('Read before saving', '2026-10-24') RETURNING id`)
  assert.equal(await legible(editor, rows[0].id), null, 'edit-task in its circle reads it')
  assert.match((await legible('nobody@handlers.example', rows[0].id)) ?? '', /^a body's save is by someone who does not read this task of ag; a mandate there that reads it would allow it$/)
})
