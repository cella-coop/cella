// Membership-project's handlers, on a database holding the app's core,
// the membership and project feats and this graft: a share is granted
// under the id it claims, in its project's currency on the verdict date,
// and one beyond what is left of the budget refused by the graft's
// trigger; a placing written whole replaces the one before it, one of no
// lead and no members leaving none; a project not there is refused before
// anything is written, and one archived by the placing's rules. Run by
// `cella test slice membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's writes, each called with one item, answering its write's outcome.
const place = single(api.placeProject)
const share = single(api.shareProject)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'camille@test.example'
const hugo = 'hugo@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const membersOf = async (project: string) => ({
  lead: (await db.query<{ member: string }>('SELECT member FROM membership_project.lead WHERE project = $1', [project])).rows.map((r) => r.member),
  members: (await db.query<{ member: string }>('SELECT member FROM membership_project.member WHERE project = $1 ORDER BY member', [project])).rows.map((r) => r.member),
})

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
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
  for (const [address, name] of [[actor, 'Camille Martin'], [hugo, 'Hugo Lefèvre']]) {
    await db.query(
      `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, $2) ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2021-03-01', 1)`,
      [address, name],
    )
  }
  await db.query(
    `INSERT INTO project.project (id, title, started, budget, archived) VALUES
       ('ferrand', 'Maison Ferrand, packaging', '2026-09-01', cella.amount(1400000), NULL),
       ('labels', 'Maison Ferrand, labels', '2026-03-01', NULL, '2026-08-31')`,
  )
})

after(async () => {
  await db.end()
})

test('a share is granted under the id it claims, in its project\'s currency on the verdict date, and one beyond the budget refused', async () => {
  const out = await share({ project: 'ferrand', member: hugo, amount: 200000 }, as)
  assert.equal(out.state, 'settled', reason(out))
  const { rows: [held] } = await db.query<{ id: string; currency: string; granted: string; circle: string }>(
    `SELECT s.id::text AS id, s.currency, to_char(s.granted, 'YYYY-MM-DD') AS granted, p.circle FROM membership_project.share s JOIN project.project p ON p.id = s.project WHERE s.project = 'ferrand'`,
  )
  assert.deepEqual(out.state === 'settled' && out.value, { project: 'ferrand', member: hugo, amount: 200000, circle: held.circle, currency: held.currency, share: Number(held.id), granted: '2026-10-24' })
  assert.match(reason(await share({ project: 'ferrand', member: hugo, amount: 1200001 }, as)), /exceeds what is left of ferrand's budget, 1200000 of 1400000 cents/)
  assert.equal(reason(await share({ project: 'p-404', member: hugo, amount: 100 }, as)), 'no project p-404')
})

test('a placing written whole replaces the one before it, and one of no lead and no members leaves none', async () => {
  const out = await place({ project: 'ferrand', lead: hugo, members: [hugo, actor] }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.deepEqual(await membersOf('ferrand'), { lead: [hugo], members: [actor, hugo] })
  const again = await place({ project: 'ferrand', lead: null, members: [actor] }, as)
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual(await membersOf('ferrand'), { lead: [], members: [actor] })
  const emptied = await place({ project: 'ferrand', lead: null, members: [] }, as)
  assert.equal(emptied.state, 'settled', reason(emptied))
  assert.deepEqual(await membersOf('ferrand'), { lead: [], members: [] })
})

test('a placing of a project not there is refused before anything is written, and of one archived by its rules', async () => {
  assert.equal(reason(await place({ project: 'p-404', lead: null, members: [] }, as)), 'no project p-404')
  assert.match(reason(await place({ project: 'labels', lead: null, members: [] }, as)), /the project was archived/)
})
