// membership-task's assignment judged by core's guard of enabling, on a
// database holding the app's core, the membership and task feats and
// this graft: a task of Web's given to a member is refused while Web
// enables no task, naming the feature and Web and saying the assignment
// binds a record of Web's, the task its own end, membership needing no
// enabling, and settles once it enables tasks, its entry naming the
// task's circle. Run by `cella test slice membership-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's assign, called with one item, answering its write's outcome.
const assign = single(api.assignTask)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string) =>
  new RegExp(`^membership-task:task:assign binds a record of ${circle}: ${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'membership-task:task:assign' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('lea@test.example', 'Léa') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (address, status, since, shares) VALUES ('lea@test.example', 'active', '2022-01-10', 20)`,
  )
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('web', 't-9001', 'Proof the shop', '2026-10-20')`)
})

after(async () => {
  await db.end()
})

test("a task of Web's is assigned only once Web enables tasks", async () => {
  const c = 'web'
  assert.match(reason(await assign({ task: 't-9001', member: 'lea@test.example' }, as)), refusal('task', c, 'no feature'))
  await enable(c, 'task')
  const out = await assign({ task: 't-9001', member: 'lea@test.example' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
