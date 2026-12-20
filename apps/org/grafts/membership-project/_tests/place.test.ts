// The placing's guard alone, on a database holding the app's core, the
// member and project feats and this graft: `membership_project.places`
// refuses a placing naming a project that does not exist or was archived,
// one of no lead and no members among them, and one naming a person who
// is no active member, the lead first, and lets one naming a live project
// and active members. Run by `cella test slice membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const places = async (payload: object) => (await db.query<{ r: string | null }>('SELECT membership_project.places($1) AS r', [payload])).rows[0].r

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('ferrand-packaging', 'Maison Ferrand, packaging', '2026-09-01')`)
  await db.query(`INSERT INTO project.project (id, title, started, archived) VALUES ('ferrand-labels', 'Maison Ferrand, labels', '2026-03-01', '2026-08-31')`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  // m-1 is an active member, and m-2 no member at all.
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('m-1', 'M One')) INSERT INTO membership.member (address, status, since, shares) VALUES ('m-1', 'active', '2021-03-01', 1)`,
  )

})

after(async () => {
  await db.end()
})

test('a placing of a project that does not exist is refused, of one that does let', async () => {
  assert.equal(await places({ project: 'p-404', lead: null, members: [] }), 'no project p-404. Name a project the coop holds.')
  assert.equal(await places({ project: 'ferrand-packaging', lead: null, members: [] }), null)
})

test('a placing of an archived project is refused, emptied or not', async () => {
  assert.equal(await places({ project: 'ferrand-labels', lead: null, members: [] }), 'ferrand-labels was archived on 2026-08-31. Set the members of a live project.')
  assert.equal(await places({ project: 'ferrand-labels', lead: 'm-1', members: ['m-1'] }), 'ferrand-labels was archived on 2026-08-31. Set the members of a live project.')
  assert.equal(await places({ project: 'ferrand-packaging', lead: 'm-1', members: ['m-1'] }), null)
})

test('a placing naming a person who is no active member is refused, the lead first, then the members in their order', async () => {
  const why = 'a project member named is no active member: a project\'s members are active members. Place active members of the coop alone.'
  assert.equal(await places({ project: 'ferrand-packaging', lead: 'm-2', members: ['m-1'] }), why)
  assert.equal(await places({ project: 'ferrand-packaging', lead: 'm-1', members: ['m-1', 'm-2'] }), why)
  assert.equal(await places({ project: 'ferrand-packaging', lead: null, members: ['nobody'] }), why)
  assert.equal(await places({ project: 'ferrand-packaging', lead: 'm-1', members: [] }), null)
})
