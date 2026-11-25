// The crew's guard alone, on a database holding the app's core, the
// member and project feats and this graft: `membership_project.crews`
// refuses a crew naming a project that does not exist, as one of no lead
// and no members writes no row for the trigger to judge, and lets one
// naming a project that does. Run by `cella test slice
// membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const crews = async (payload: object) => (await db.query<{ r: string | null }>('SELECT membership_project.crews($1) AS r', [payload])).rows[0].r

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('ferrand-packaging', 'Maison Ferrand, packaging', '2026-09-01')`)
})

after(async () => {
  await db.end()
})

test('a crew of a project that does not exist is refused, of one that does let', async () => {
  assert.equal(await crews({ project: 'p-404', lead: null, members: [] }), 'no project p-404')
  assert.equal(await crews({ project: 'ferrand-packaging', lead: null, members: [] }), null)
})
