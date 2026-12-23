// membership-task's assignment judged by core's guard of the power, on a
// database holding the app's core, the membership and task feats and
// this graft: the write names the task's circle, and the guard judges it
// over that circle, so a task of Web's is assigned under a mandate of
// edit-task scoped to Web, and refused under one scoped to Brand or to
// the root; and the graft's guard refuses unassigning a task that does
// not exist, which the power alone, judged over the root, would let. Run
// by `cella test slice membership-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { assigned } from '../server/drivers/pg/assignment.ts'

// The graft's assign, called with one item, answering its write's outcome.
const assign = single(api.assignTask)

const db = new pg.Client()
const scope = 'test.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

before(async () => {
  await db.connect()
  // Core's guard of the power and the graft's own judge the write: the
  // guard of enabling, and every other, is dropped, so what refuses it is
  // the scope of the actor's mandate, or a task that is not there.
  await db.query(
    `DELETE FROM cella.guard WHERE op = 'membership-task:task:assign'
       AND fn NOT IN ('circle_person.empowered(jsonb)'::regprocedure, 'membership_task.assigns(jsonb)'::regprocedure)`,
  )
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('lea@test.example', 'Léa') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (address, status, since, shares) VALUES ('lea@test.example', 'active', '2022-01-10', 20)`,
  )
  await db.query(`INSERT INTO person.person (address, name) VALUES ('yusuf@test.example', 'Yusuf'), ('hugo@test.example', 'Hugo'), ('camille@test.example', 'Camille')`)
  // The root's seats count for its active members alone.
  await db.query(`INSERT INTO membership.member (address, status, since, shares) VALUES ('camille@test.example', 'active', '2022-01-10', 20)`)
  await db.query(
    `INSERT INTO circle.role (id, circle, name) VALUES ('web-ops', 'web', 'Web ops'), ('brand-ops', 'brand', 'Brand ops'), ('root-ops', circle.assembly(), 'Root ops')`,
  )
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-ops', circle.assembly(), 'edit-task', 'm-2026-101/1', '2026-01-01', 'web'),
       ('brand-ops', circle.assembly(), 'edit-task', 'm-2026-101/2', '2026-01-01', 'brand'),
       ('root-ops', circle.assembly(), 'edit-task', 'm-2026-101/3', '2026-01-01', circle.assembly())`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('web', 'yusuf@test.example', 'web-ops'), ('brand', 'hugo@test.example', 'brand-ops'), (circle.assembly(), 'camille@test.example', 'root-ops')`,
  )
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('web', 't-9001', 'Proof the shop', '2026-10-20')`)
})

after(async () => {
  await db.end()
})

test("a task of Web's is assigned under a mandate scoped to Web, never one scoped to Brand or the root", async () => {
  const task = { task: 't-9001', member: 'lea@test.example' }
  assert.match(reason(await assign(task, as('hugo@test.example'))), /^the actor holds edit-task by no mandate covering web's records: mandate \d+ grants it to brand-ops in brand over brand's records/)
  assert.match(reason(await assign(task, as('camille@test.example'))), /^the actor holds edit-task by no mandate covering web's records: mandate \d+ grants it to root-ops in ag over ag's records/)
  const out = await assign(task, as('yusuf@test.example'))
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
})

test('a task that does not exist is not unassigned, even under a mandate scoped to the root', async () => {
  const out = await assign({ task: 't-404', member: null }, as('camille@test.example'))
  assert.equal(reason(out), 'no task t-404. Name a task the coop holds.')
})

test('a task given again goes to the new assignee, and one taken from them keeps no row', async () => {
  const again = await assign({ task: 't-9001', member: 'camille@test.example' }, as('yusuf@test.example'))
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual((await db.query(`SELECT member FROM membership_task.assignment WHERE task = 't-9001'`)).rows, [{ member: 'camille@test.example' }])
  const taken = await assign({ task: 't-9001', member: null }, as('yusuf@test.example'))
  assert.equal(taken.state, 'settled', reason(taken))
  assert.deepEqual(taken.state === 'settled' && taken.value, { task: 't-9001', member: null, circle: 'web' })
  assert.deepEqual((await db.query(`SELECT member FROM membership_task.assignment WHERE task = 't-9001'`)).rows, [])
  // An assignee who is no active member is refused by the graft's trigger.
  assert.match(reason(await assign({ task: 't-9001', member: 'hugo@test.example' }, as('yusuf@test.example'))), /the assignee is no active member/)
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

test('the members a task may go to read as their reader: one who reads no member reads none', async () => {
  assert.notDeepEqual((await assigned(db, ['t-9001']))[0].members, [])
  assert.deepEqual(await asNobody(() => assigned(db, ['t-9001'])), [{ assignee: null, members: [] }])
})
