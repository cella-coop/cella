// A filing stands when its task moves to another circle, each read judged
// again as its reader, on a database holding the app's core, the project
// and task feats and this graft: a project of Home's holds a task of
// Old's, and the task then moves to New, written as a fold would write
// it, since no command moves a task's circle. A reader of Home and Old
// reads the task whole before the move and as a Restricted row after it;
// a reader of Home and New reads it Restricted before and whole after;
// the filing stands throughout, and `circle.linked` reads it to a reader
// of Old alone before the move and of New alone after it. The slice's
// other tests share the database, so this one keeps to circles, people,
// a project and a task of its own. Run by `cella test slice project-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const old = 'moves-old@test.example'
const fresh = 'moves-new@test.example'
const oldAlone = 'moves-old-alone@test.example'
const newAlone = 'moves-new-alone@test.example'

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
  reading<{ id: string | null; title: string | null }>(actor, `SELECT id, title FROM project_task.tasks WHERE project = 'moves-home' ORDER BY n`)
const linked = (actor: string) =>
  reading<{ task: string }>(actor, `SELECT task FROM circle.linked(NULL::project_task.filing) WHERE project = 'moves-home'`).then((r) => r.map((x) => x.task))
const filed = async () => (await db.query(`SELECT task, project FROM project_task.filing WHERE project = 'moves-home'`)).rows

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('moves-home', 'Home'), ('moves-old', 'Old'), ('moves-new', 'New')`)
  await db.query(
    `INSERT INTO person.person (address, name) VALUES ($1, 'Old reader'), ($2, 'New reader'), ($3, 'Old alone'), ($4, 'New alone')`,
    [old, fresh, oldAlone, newAlone],
  )
  await db.query(
    `INSERT INTO circle.role (id, circle, name) VALUES
       ('moves-home-eye', 'moves-home', 'Home eye'), ('moves-old-eye', 'moves-old', 'Old eye'), ('moves-new-eye', 'moves-new', 'New eye')`,
  )
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('moves-home-eye', circle.assembly(), 'read', 'm-2026-302/1', '2026-01-01', 'moves-home'),
       ('moves-old-eye', circle.assembly(), 'read', 'm-2026-302/2', '2026-01-01', 'moves-old'),
       ('moves-new-eye', circle.assembly(), 'read', 'm-2026-302/3', '2026-01-01', 'moves-new')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('moves-home', $1, 'moves-home-eye'), ('moves-old', $1, 'moves-old-eye'),
       ('moves-home', $2, 'moves-home-eye'), ('moves-new', $2, 'moves-new-eye'),
       ('moves-old', $3, 'moves-old-eye'), ('moves-new', $4, 'moves-new-eye')`,
    [old, fresh, oldAlone, newAlone],
  )
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('moves-home', 'moves-home', 'Moving house', '2026-09-01')`)
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('moves-old', 'moves-1', 'Pack the boxes', '2026-10-20')`)
  await db.query(`INSERT INTO project_task.filing (task, project) VALUES ('moves-1', 'moves-home')`)
})

after(async () => {
  await db.end()
})

test('a filing stands when its task moves to another circle, and each read is judged again against the circle it holds now', async () => {
  assert.deepEqual(await listed(old), [{ id: 'moves-1', title: 'Pack the boxes' }], "before the move, Old's reader reads the task whole")
  assert.deepEqual(await listed(fresh), [{ id: null, title: null }], "before the move, New's reader reads it Restricted")
  assert.deepEqual(await linked(oldAlone), ['moves-1'], 'a reader of Old alone reads its filing through circle.linked')
  assert.deepEqual(await linked(newAlone), [], 'a reader of New alone reads no filing')

  await db.query(`UPDATE task.task SET circle = 'moves-new' WHERE id = 'moves-1'`)

  assert.deepEqual(await filed(), [{ task: 'moves-1', project: 'moves-home' }], 'the filing stands: nothing is copied or moved with the task')
  assert.deepEqual(await listed(old), [{ id: null, title: null }], "after the move, Old's reader alone reads it Restricted")
  assert.deepEqual(await listed(fresh), [{ id: 'moves-1', title: 'Pack the boxes' }], "after the move, New's reader reads it whole")
  assert.deepEqual(await linked(oldAlone), [], 'a reader of Old alone no longer reads its filing')
  assert.deepEqual(await linked(newAlone), ['moves-1'], 'a reader of New alone now reads it')
})
