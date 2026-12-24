// contact-project's link judged by core's guard of the power over every
// circle it changes or binds, on a database holding the app's core, the
// contact and project feats and this graft: a project of Web's linked to
// a client of Ops's needs manage-project over Web's projects and
// edit-contact over Ops's contacts, so it is refused, naming Ops, while
// the actor holds the first alone, and settles once they hold both, its
// entry naming the project's circle. Run by `cella test slice
// contact-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's link, called with one item, answering its write's outcome.
const link = single(api.linkProject)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'sacha@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

before(async () => {
  await db.connect()
  // Core's guard of the power alone judges the write: the guard of
  // enabling, and every other, is dropped, so what refuses it is the
  // scope of the actor's mandates.
  await db.query(`DELETE FROM cella.guard WHERE op = 'contact-project:project:link' AND fn <> 'circle_person.empowered(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('ops', 'Ops')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Sacha')`, [actor])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('web-ops', 'web', 'Web ops'), ('ops-lead', 'ops', 'Ops lead')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-ops', circle.assembly(), 'manage-project', 'm-2026-102/1', '2026-01-01', 'web')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('web', $1, 'web-ops')`, [actor])
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('web', 'site', 'New site', '2026-09-01')`)
  await db.query(`INSERT INTO contact.contact (circle, id, name, client) VALUES ('ops', 'halles', 'Les Halles Paysannes', 'active')`)
})

after(async () => {
  await db.end()
})

test("a project of Web's is linked to a client of Ops's only by one holding power over both circles", async () => {
  const commission = { project: 'site', contact: 'halles' }
  assert.match(reason(await link(commission, as)), /^contact-project:project:link binds a record of ops: the actor holds no mandate for edit-contact over ops's records/)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('ops-lead', circle.assembly(), 'edit-contact', 'm-2026-102/2', '2026-01-01', 'ops')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('ops', $1, 'ops-lead')`, [actor])
  const out = await link(commission, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
})
