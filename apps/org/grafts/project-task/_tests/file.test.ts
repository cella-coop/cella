// Filing a task under a project, on a database holding the app's core,
// the project and task feats and this graft: the handler loads the task
// and its filing, evolves the filing by its domain event and appends it,
// a second filing moving the task; a task made on a project's page is
// made by the task feat's own write and filed in the same one; a task not
// there is refused before anything is written, and an archived project
// by the graft's trigger. Run by `cella test slice project-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { filed as placed } from '../server/drivers/pg/filing.ts'

// The graft's filing, called with one item, answering its write's outcome.
const file = single(api.fileTask)
const { within } = api

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const filed = async () => (await db.query<{ task: string; project: string; milestone: number | null }>('SELECT task, project, milestone FROM project_task.filing ORDER BY task')).rows

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(
    `INSERT INTO project.project (id, title, started, archived) VALUES
       ('shop', 'Online shop', '2026-09-01', NULL), ('fair', 'Book fair', '2026-09-01', NULL), ('catalogue', 'Catalogue', '2026-06-01', '2026-09-30')`,
  )
  await db.query(`INSERT INTO project.milestone (project, n, title) VALUES ('fair', 1, 'Stand')`)
  await db.query(`INSERT INTO task.task (id, title, created) VALUES ('t-9001', 'Proof the shop', '2026-10-20')`)
})

after(async () => {
  await db.end()
})

test('a task is filed under a project, and a second filing moves it under another and its milestone', async () => {
  const out = await file({ task: 't-9001', project: 'shop' }, as)
  assert.equal(out.state, 'settled', reason(out))
  const { rows: [{ circle }] } = await db.query<{ circle: string }>(`SELECT circle FROM task.task WHERE id = 't-9001'`)
  assert.deepEqual(out.state === 'settled' && out.value, { task: 't-9001', project: 'shop', circle })
  const again = await file({ task: 't-9001', project: 'fair', milestone: 1 }, as)
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual(await filed(), [{ task: 't-9001', project: 'fair', milestone: 1 }])
})

test("a task made on a project's page is made and filed under it in one write", async () => {
  const out = await within({ title: 'Book the stand', project: 'fair', milestone: 1 }, as)
  assert.equal(out.state, 'settled', reason(out))
  const task = out.state === 'settled' ? out.value.task : ''
  assert.deepEqual((await filed()).filter((f) => f.task === task), [{ task, project: 'fair', milestone: 1 }])
  const { rows } = await db.query<{ form: Record<string, unknown> }>(`SELECT form FROM cella.log WHERE op = 'task:task:create' ORDER BY n DESC LIMIT 1`)
  assert.equal(rows[0].form.project, 'fair')
})

test('a task not there is refused before anything is written, and an archived project by the trigger', async () => {
  assert.equal(reason(await file({ task: 't-404', project: 'shop' }, as)), 'no task t-404')
  assert.match(reason(await file({ task: 't-9001', project: 'catalogue' }, as)), /catalogue was archived on 2026-09-30: it takes no tasks/)
  // Nothing of a refused filing stays.
  assert.deepEqual((await filed()).filter((f) => f.task === 't-9001'), [{ task: 't-9001', project: 'fair', milestone: 1 }])
})

// What `run` reads as the app for one who holds no mandate here, through
// the row-level policies the feats' published queries read under.
const asNobody = async <T>(run: () => Promise<T>): Promise<T> => {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@test.example', true)`)
    return await run()
  } finally {
    await db.query('ROLLBACK')
  }
}

test('the places a task may be filed read as their reader: one who reads no project reads none', async () => {
  assert.notDeepEqual((await placed(db, ['t-9001']))[0].options, [])
  assert.deepEqual(await asNobody(() => placed(db, ['t-9001'])), [{ place: null, options: [] }])
})
