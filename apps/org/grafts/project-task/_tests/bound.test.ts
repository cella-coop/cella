// project-task's filing judged by core's guard of the power over every
// circle it changes or binds, on a database holding the app's core, the
// project and task feats and this graft: a task of Web's filed under a
// project of Ops's needs edit-task over Web's tasks and manage-project
// over Ops's projects, so it is refused, naming Ops, while the actor holds
// the first alone, and settles once they hold both, its entry naming the
// task's circle. A task made already in a project of Lab's, `within`,
// task's creation naming its project, is judged the same: refused, naming
// Lab, while the actor holds edit-task over the coop's tasks alone, made
// at once where it names no project, which binds none, and settles once
// they hold manage-project over Lab's projects too. Run by `cella test
// slice project-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import * as taskApi from '@cella/org-task/api'

// The graft's filing, called with one item, answering its write's outcome.
const file = single(api.fileTask)
// The graft's creation of a task already in a project, and task's own.
const within = api.within
const create = single(taskApi.create)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

before(async () => {
  await db.connect()
  // Core's guard of the power alone judges the write: the guard of
  // enabling, and every other, is dropped, so what refuses it is the
  // scope of the actor's mandates.
  await db.query(`DELETE FROM cella.guard WHERE (op = 'project-task:task:file' OR op = 'task:task:create') AND fn <> 'circle_person.empowered(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('ops', 'Ops'), ('lab', 'Lab')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Yusuf')`, [actor])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('web-ops', 'web', 'Web ops'), ('ops-lead', 'ops', 'Ops lead')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-ops', circle.assembly(), 'edit-task', 'm-2026-102/1', '2026-01-01', 'web')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('web', $1, 'web-ops')`, [actor])
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('ops', 'shop', 'Online shop', '2026-09-01'), ('lab', 'kiosk', 'Kiosk', '2026-09-01')`)
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('web', 't-9001', 'Proof the shop', '2026-10-20')`)
})

after(async () => {
  await db.end()
})

test("a task of Web's is filed under a project of Ops's only by one holding power over both circles", async () => {
  const filing = { task: 't-9001', project: 'shop' }
  assert.match(
    reason(await file(filing, as)),
    /^project-task:task:file binds a record of ops: the actor holds no mandate for manage-project over ops's records/,
  )
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('ops-lead', circle.assembly(), 'manage-project', 'm-2026-102/2', '2026-01-01', 'ops')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('ops', $1, 'ops-lead')`, [actor])
  const out = await file(filing, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
})

test("a task made already in a project of Lab's needs power over Lab's projects, and one made in none binds nothing", async () => {
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-ops', circle.assembly(), 'edit-task', 'm-2026-102/3', '2026-01-01', circle.assembly())`,
  )
  const made = { title: 'Paint the kiosk', project: 'kiosk' }
  assert.match(reason(await within(made, as)), /^task:task:create binds a record of lab: the actor holds manage-project by no mandate covering lab's records/)
  const alone = await create({ title: 'Sweep the yard' }, as)
  assert.equal(alone.state, 'settled', reason(alone))
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('ops-lead', circle.assembly(), 'manage-project', 'm-2026-102/4', '2026-01-01', 'lab')`,
  )
  const out = await within(made, as)
  assert.equal(out.state, 'settled', reason(out))
  const { rows } = await db.query(`SELECT f.project FROM project_task.filing f WHERE f.task = $1`, [out.state === 'settled' ? out.value.task : ''])
  assert.deepEqual(rows, [{ project: 'kiosk' }])
})
