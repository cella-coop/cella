// task's move judged by core's guard of enabling, on a database holding
// the app's core and the task feat: the move names the task's circle,
// read from the task, and a request naming another is refused as not
// what its member signed; a task of Web's moved is refused while Web
// enables no task and settles once it does; and a write of a task op
// whose payload names no circle is refused, naming the op, unless task
// registers it the root's by design (`circle.rootward`). Run by `cella
// test slice task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, write, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { move as moving } from '../server/api/index.ts'

// Task's move, called with one item, answering its write's outcome.
const move = single(moving)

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
  // Core's guard of enabling alone judges the move: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables, or a circle it does not name.
  await db.query(`DELETE FROM cella.guard WHERE op = 'task:task:move' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ('brand', 'task')`)
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('web', 't-9001', 'Proof the shop', '2026-10-20')`)
})

after(async () => {
  await db.end()
})

test("a task of Web's is moved only once Web enables tasks", async () => {
  const input = { task: 't-9001', status: 'active' as const }
  assert.match(reason(await move(input, as)), refusal('task', 'web', 'no feature'))
  await enable('web', 'task')
  const out = await move(input, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
  // A request naming Brand, which enables the feature, is refused: the
  // payload names the record's own circle, which the member did not sign.
  const brand = { ...input, circle: 'brand' }
  assert.match(reason(await move(brand, as)), /^the payload's circle is not what the member signed/)
})

// A write of task:task:move made by hand, its payload naming no circle,
// as a handler that forgot it would make.
const unnamed = () =>
  write(as, {
    op: 'task:task:move',
    request: { task: 't-9001', status: 'review' },
    state: async () => ({ task: 't-9001', status: 'review', completed: null }),
    payload: (v) => ({ ...v }),
  })

test('a write naming no circle is refused, naming its op, unless its feat registers it the root\'s by design', async () => {
  assert.match(
    reason(await unnamed()),
    /^task:task:move names no circle: its handler names the circle of the record it writes, read from the record, or its feat registers it the root's by design \(circle\.register_rootward\)$/,
  )
  await db.query(`SELECT circle.register_rootward('task:task:move', 'task')`)
  try {
    const out = await unnamed()
    assert.equal(out.state, 'settled', reason(out))
  } finally {
    await db.query(`DELETE FROM circle.rootward WHERE op = 'task:task:move'`)
  }
})
