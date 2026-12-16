// project-task's filing judged by core's guard of enabling, on a database
// holding the app's core, the project and task feats and this graft: a
// task of Web's filed under a project is refused while Web enables
// neither project nor task, then while it enables project alone, each
// refusal naming the feature and Web, and settles once it enables both,
// its entry naming the task's circle. Run by `cella test slice
// project-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's filing, called with one item, answering its write's outcome.
const file = single(api.fileTask)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string) =>
  new RegExp(`^${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'project-task:task:file' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('web', 'shop', 'Online shop', '2026-09-01')`)
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('web', 't-9001', 'Proof the shop', '2026-10-20')`)
})

after(async () => {
  await db.end()
})

test("a task of Web's is filed under a project only once Web enables project and task", async () => {
  const c = 'web'
  assert.match(reason(await file({ task: 't-9001', project: 'shop' }, as)), refusal('project', c, 'no feature'))
  await enable(c, 'project')
  assert.match(reason(await file({ task: 't-9001', project: 'shop' }, as)), refusal('task', c, 'project'))
  await enable(c, 'task')
  const out = await file({ task: 't-9001', project: 'shop' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
