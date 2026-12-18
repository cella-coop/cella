// The placing's guard alone, on a database holding the app's core, the
// member and project feats and this graft: `membership_project.places`
// refuses a placing naming a project that does not exist or was archived,
// as one of no lead and no members writes no row for the trigger to
// judge, and lets one naming a live project. Run by `cella test slice
// membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const places = async (payload: object) => (await db.query<{ r: string | null }>('SELECT membership_project.places($1) AS r', [payload])).rows[0].r

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('ferrand-packaging', 'Maison Ferrand, packaging', '2026-09-01')`)
  await db.query(`INSERT INTO project.project (id, title, started, archived) VALUES ('ferrand-labels', 'Maison Ferrand, labels', '2026-03-01', '2026-08-31')`)
})

after(async () => {
  await db.end()
})

test('a placing of a project that does not exist is refused, of one that does let', async () => {
  assert.equal(await places({ project: 'p-404', lead: null, members: [] }), 'no project p-404')
  assert.equal(await places({ project: 'ferrand-packaging', lead: null, members: [] }), null)
})

test('a placing of an archived project is refused in the trigger\'s words, emptied or not', async () => {
  assert.equal(await places({ project: 'ferrand-labels', lead: null, members: [] }), 'ferrand-labels was archived on 2026-08-31')
  assert.equal(await places({ project: 'ferrand-labels', lead: 'm-1', members: ['m-1'] }), 'ferrand-labels was archived on 2026-08-31')
  assert.equal(await places({ project: 'ferrand-packaging', lead: 'm-1', members: ['m-1'] }), null)
})
