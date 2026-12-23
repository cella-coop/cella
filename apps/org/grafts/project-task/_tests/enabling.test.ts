// project-task's filing judged by core's guard of enabling, on a database
// holding the app's core, the project and task feats and this graft, each
// feature in the circle of its own end: a task of Web's filed under a
// project of Web's is refused while Web enables neither project nor task,
// then while it enables project alone, each refusal naming the feature and
// Web, the project's saying the filing binds a record of Web's, and settles
// once it enables both, its entry naming the task's circle; a task of
// Web's filed under a project of Ops's is refused while Ops enables no
// project, naming Ops, whatever Web enables, and settles once Ops enables
// it. Run by `cella test slice project-task`.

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
const refusal = (feat: string, circle: string, enables: string, bound = false) =>
  new RegExp(
    `^${bound ? `project-task:task:file binds a record of ${circle}: ` : ''}${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`,
  )

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'project-task:task:file' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('ops', 'Ops')`)
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('web', 'shop', 'Online shop', '2026-09-01'), ('ops', 'stock', 'Stocktake', '2026-09-01')`)
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('web', 't-9001', 'Proof the shop', '2026-10-20'), ('web', 't-9002', 'Count the shelves', '2026-10-20')`)
})

after(async () => {
  await db.end()
})

test("a task of Web's is filed under a project of Web's only once Web enables project and task", async () => {
  const c = 'web'
  assert.match(reason(await file({ task: 't-9001', project: 'shop' }, as)), refusal('project', c, 'no feature', true))
  await enable(c, 'project')
  assert.match(reason(await file({ task: 't-9001', project: 'shop' }, as)), refusal('task', c, 'project'))
  await enable(c, 'task')
  const out = await file({ task: 't-9001', project: 'shop' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})

test("a task of Web's is filed under a project of Ops's only once Ops enables project, whatever Web enables", async () => {
  await enable('ops', 'task')
  assert.match(reason(await file({ task: 't-9002', project: 'stock' }, as)), refusal('project', 'ops', 'task', true))
  await enable('ops', 'project')
  await db.query(`DELETE FROM circle.enabled_feature WHERE circle = 'web' AND feat = 'project'`)
  const out = await file({ task: 't-9002', project: 'stock' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
})
