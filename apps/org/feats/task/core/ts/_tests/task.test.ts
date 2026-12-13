// The tasks alone, on a database holding only the app's core and this
// feat: tasks number in order, a task is done exactly when it has its
// day, and each field is its own register; and its handlers write what
// evolve leaves, refusing a move to done and a task not there before the
// append, and an append over a task moved since its load. Run by
// `cella test slice task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Created, type Entry, type Moved } from '../shared/models/index.ts'
import { change, complete, create, move } from '../server/handlers/task.ts'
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

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The log's settled entries, in order, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload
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
  await db.query(`INSERT INTO person.device (key, address, label, enrolled) VALUES (decode($1, 'hex'), $2, 'laptop', '2025-01-01')`, [(await fixture(editor, 'laptop')).key, editor])
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-staff', $1, 'Staff')`, [root])
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-staff', $1, 'edit-task', 'm-test/edit-task', '2025-01-01')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-staff')`, [root, editor])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'task')`, [root])
})

test('each handler writes the task evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Created>(await create({ title: 'Proof the catalogue', due: '2026-11-02' }, as(editor), open))
  assert.equal(made.created, '2026-10-24')
  settledOf(await move({ task: made.task, status: 'active' }, as(editor), open))
  settledOf(await change({ task: made.task, priority: 'high' }, as(editor), open))
  const done = settledOf<Moved>(await complete({ task: made.task }, as(editor), open))
  assert.deepEqual(done, { task: made.task, circle: made.circle, status: 'done', completed: '2026-10-24' })
  const evolved = replay(await logged()).get(made.task)
  assert.ok(evolved?.title.commitment, 'the entry commits to the title')
  assert.deepEqual({ ...evolved, title: 'Proof the catalogue' }, await row(made.task))
})

test('a change of one register leaves another a write between its load and its append set', async () => {
  const made = settledOf<Created>(await create({ title: 'Book the press' }, as(editor), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE task.task SET priority = 'urgent' WHERE id = $1`, [made.task]))
  settledOf(await change({ task: made.task, due: '2026-11-09' }, as(editor), open))
  assert.deepEqual(await db.query('SELECT priority, to_char(due, \'YYYY-MM-DD\') AS due FROM task.task WHERE id = $1', [made.task]).then((r) => r.rows[0]), {
    priority: 'urgent',
    due: '2026-11-09',
  })
})

test('a move to done and a write over a task not there are refused before the append', async () => {
  const { open, seen } = counted()
  const made = settledOf<Created>(await create({ title: 'Order paper' }, as(editor), open))
  seen.appends = 0
  assert.equal(reason(await move({ task: made.task, status: 'done' as 'next' }, as(editor), open)), `${made.task} is made done by its completion, never a move`)
  assert.equal(reason(await complete({ task: 't-9999' }, as(editor), open)), 'no task t-9999')
  assert.equal(reason(await change({ task: 't-9999', priority: 'low' }, as(editor), open)), 'no task t-9999')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('an append over a task another write moved since its load is refused', async () => {
  const made = settledOf<Created>(await create({ title: 'Collect the proofs' }, as(editor), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE task.task SET status = 'review' WHERE id = $1`, [made.task]))
  assert.equal(reason(await move({ task: made.task, status: 'active' }, as(editor), open)), `${made.task} moved on since it was read`)
  assert.equal((await row(made.task)).status, 'next', 'the refusal rolled the other write back with it')
})
