// motion-proposal's weighing judged by core's guard of the power over
// every circle it changes or binds, on a database holding the app's
// core, the motion and proposal feats and this graft: weighing a proposal
// of Ops's on a motion of Web's binds the proposal, so it needs discuss
// over Ops's proposals beside propose over Web's motions; `unbound`, what
// the guard asks of every end, refuses it, naming Ops, while the actor
// holds no discuss there, and lets it once they do. A proposal not there
// is refused as such. The motion is an end too, its record's own, so the
// motion weighed is one of Web's. Run by `cella test slice motion-proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@test.example'
const day = '2026-10-24'
const op = 'motion-proposal:proposal:consider'

// Why the actor may not bind what a weighing of `proposal` binds past
// its motion, as core's guard on the power asks it.
const unbound = async (proposal: string) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [ana, op, { motion: 'm-2026-901', proposal, revision: 1, circle: 'web' }, day])).rows[0].why

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('ops', 'Ops')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana')`, [ana])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('web-lead', 'web', 'Web lead'), ('ops-lead', 'ops', 'Ops lead')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-lead', circle.assembly(), 'propose', 'm-2026-102/1', '2026-01-01', 'web')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('web', $1, 'web-lead')`, [ana])
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-901', 'web', $1, 'Pick a rota', 'consent', 'consent', '2026-10-20', '2026-11-03')`,
    [ana],
  )
  await db.query(`INSERT INTO proposal.proposal (circle, id, title, state, created, opened) VALUES ('ops', 'p-77', 'A new rota', 'open', '2026-10-01', '2026-10-02')`)
})

after(async () => {
  await db.end()
})

test("a proposal of Ops's is weighed on a motion of Web's only by one holding discuss over Ops's proposals", async () => {
  assert.match((await unbound('p-77')) ?? '', /^motion-proposal:proposal:consider binds a record of ops: the actor holds no mandate for discuss over ops's records/)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('ops-lead', circle.assembly(), 'discuss', 'm-2026-102/2', '2026-01-01', 'ops')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('ops', $1, 'ops-lead')`, [ana])
  assert.equal(await unbound('p-77'), null)
  assert.match((await unbound('p-404')) ?? '', /^motion-proposal:proposal:consider binds a record that is not there/)
})
