// A project's tasks show a task their reader cannot read as Restricted,
// on a database holding the app's core, the project and task feats and
// this graft: a project of Desk's holds a task of Desk's and one of
// Yard's. A reader of Desk alone reads both rows of its list, Yard's as
// a Restricted row after Desk's, its id, title, status, priority and due
// day null, and its count counts both; a reader of both reads both whole;
// a reader of Yard alone reads nothing of the project. Core's
// `circle.linked` reads each filing to a reader of either end, none to a
// reader of neither, and refuses a table that is no link. The slice's
// other tests share the database, so this one keeps to circles, people,
// a project and tasks of its own. Run by `cella test slice project-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'
const nobody = 'nobody@test.example'

// What `actor` reads by `sql`, on the app's role, in a transaction
// rolled back.
async function reading<T extends pg.QueryResultRow>(actor: string, sql: string): Promise<T[]> {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await db.query<T>(sql)).rows
  } finally {
    await db.query('ROLLBACK')
  }
}

const listed = (actor: string) =>
  reading(actor, `SELECT id, title, status, priority, due, phase, n FROM project_task.tasks WHERE project = 'reads-desk' ORDER BY n`)
const counted = (actor: string) => reading(actor, `SELECT tasks, done FROM project_task.count WHERE project = 'reads-desk'`)
const linked = (actor: string) =>
  reading<{ task: string }>(actor, `SELECT task FROM circle.linked(NULL::project_task.filing) WHERE project = 'reads-desk' ORDER BY task`).then((r) => r.map((x) => x.task))

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-301/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-301/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('reads-desk', 'reads-desk', 'Front desk', '2026-09-01')`)
  await db.query(
    `INSERT INTO task.task (circle, id, title, created, priority) VALUES
       ('reads-desk', 'reads-1', 'Stock the desk', '2026-10-20', 'low'),
       ('reads-yard', 'reads-2', 'Clear the yard', '2026-10-20', 'urgent')`,
  )
  await db.query(`INSERT INTO project_task.filing (task, project) VALUES ('reads-1', 'reads-desk'), ('reads-2', 'reads-desk')`)
})

after(async () => {
  await db.end()
})

test("a reader of the project alone reads its task of another circle as a Restricted row, after the tasks they read, and counts it", async () => {
  const rows = await listed(desk)
  assert.deepEqual(
    rows.map((r) => [r.id, r.title, r.status, r.priority, r.due, r.n]),
    [
      ['reads-1', 'Stock the desk', 'next', 'low', null, 1],
      [null, null, null, null, null, 2],
    ],
    "Yard's task is Restricted: no id, title, status, priority or due day, after Desk's though it is urgent",
  )
  assert.deepEqual(await counted(desk), [{ tasks: 2, done: 0 }], 'the count counts what the list shows')
})

test('a reader of both ends reads every task whole', async () => {
  assert.deepEqual(
    (await listed(both)).map((r) => [r.id, r.n]),
    [
      ['reads-2', 1],
      ['reads-1', 2],
    ],
  )
  assert.deepEqual(await counted(both), [{ tasks: 2, done: 0 }])
})

test('a reader of the task alone reads nothing of the project it is filed under', async () => {
  assert.deepEqual(await listed(yard), [])
  assert.deepEqual(await counted(yard), [])
})

test('circle.linked reads a filing to a reader of either end, none to a reader of neither, and only a link', async () => {
  assert.deepEqual(await linked(desk), ['reads-1', 'reads-2'], 'a reader of the project reads both of its filings')
  assert.deepEqual(await linked(yard), ['reads-2'], 'a reader of one task alone reads its filing')
  assert.deepEqual(await linked(nobody), [], 'a reader of no circle reads no filing')
  assert.deepEqual(
    (await reading<{ task: string }>(desk, `SELECT task FROM project_task.filing WHERE project = 'reads-desk' ORDER BY task`)).map((r) => r.task),
    ['reads-1'],
    "the link table's own policy stays an AND: read through it, a filing reads where both ends do",
  )
  await assert.rejects(reading(desk, 'SELECT * FROM circle.linked(NULL::task.task)'), (e: { code?: string; message: string }) => {
    assert.equal(e.code, '22023')
    assert.match(e.message, /^task\.task is no link table/)
    return true
  })
})
