// Linking a project to its client, on a database holding the app's core,
// the contact and project feats and this graft: the handler loads the
// project and its commission, evolves the commission by its domain event
// and appends it, a second link moving the project to another client; a
// project not there is refused before anything is written, and a contact
// that is no client by the graft's trigger. Run by `cella test slice
// contact-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { commissioned as projectsOf } from '../server/drivers/pg/commission.ts'

// The graft's link, called with one item, answering its write's outcome.
const link = single(api.linkProject)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'camille@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const commissioned = async () => (await db.query<{ project: string; contact: string }>('SELECT project, contact FROM contact_project.commission ORDER BY project')).rows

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
  await db.query(`INSERT INTO contact.contact (id, name, client) VALUES ('halles', 'Les Halles Paysannes', 'active'), ('clairval', 'Ville de Clairval', 'lead'), ('mill', 'The Mill', NULL)`)
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('shop', 'Online shop', '2026-09-01')`)
})

after(async () => {
  await db.end()
})

test('a project is linked to its client, and a second link moves it to another', async () => {
  const out = await link({ project: 'shop', contact: 'halles' }, as)
  assert.equal(out.state, 'settled', reason(out))
  const { rows: [{ circle }] } = await db.query<{ circle: string }>(`SELECT circle FROM project.project WHERE id = 'shop'`)
  assert.deepEqual(out.state === 'settled' && out.value, { project: 'shop', contact: 'halles', circle })
  const again = await link({ project: 'shop', contact: 'clairval' }, as)
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual(await commissioned(), [{ project: 'shop', contact: 'clairval' }])
})

test('a project not there is refused before anything is written, and a contact that is no client by the trigger', async () => {
  assert.equal(reason(await link({ project: 'p-404', contact: 'halles' }, as)), 'no project p-404')
  assert.match(reason(await link({ project: 'shop', contact: 'mill' }, as)), /mill is no client, so no project is for it: set its client role on its page first/)
  assert.deepEqual(await commissioned(), [{ project: 'shop', contact: 'clairval' }])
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

test("a client's projects read as their reader: one who reads no project reads none of them", async () => {
  await db.query(`INSERT INTO contact_project.commission (project, contact) VALUES ('shop', 'halles') ON CONFLICT (project) DO UPDATE SET contact = excluded.contact`)
  assert.deepEqual((await projectsOf(db, ['halles']))[0].map((p) => p.id), ['shop'])
  assert.deepEqual(await asNobody(() => projectsOf(db, ['halles'])), [[]])
})
