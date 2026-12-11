// A circle's role, alone, on a database holding only the app's core: a
// role every circle has (`*`) is a grantee as it is held in each circle,
// one row for each pair, made as a circle or a `*` role is, and a mandate
// on it is used by a seat in that role in that circle alone. Run by
// `cella test slice circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@example.org'
const day = '2026-06-01'

const pairs = async (role: string) =>
  (
    await db.query<{ id: string; circle: string }>(
      `SELECT id, circle FROM circle.grantee WHERE kind = 'circle_role' AND role = $1 ORDER BY circle`,
      [role],
    )
  ).rows
const may = async (power: string, about: string) =>
  (await db.query<{ may: boolean }>('SELECT circle_person.may($1, $2, NULL, $3, $4) AS may', [ana, power, about, day])).rows[0].may

// Each test stages its circles, roles, seat and mandates in its own
// transaction and rolls them back.
const staged = async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('lead', '*', 'Circle lead') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana') ON CONFLICT DO NOTHING`, [ana])
  await db.query(`INSERT INTO circle.tenure (holder, role, circle, since) VALUES ($1, 'lead', 'web', '2026-01-01')`, [ana])
}

const grant = (grantee: string, power: string, scope: string | null, policy: string) =>
  db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES ($1, 'ag', $2, $3, $4, '2026-01-01')`,
    [grantee, power, policy, scope],
  )

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('a circle and a * role each make a grantee for every pair of them, by one id', async () => {
  await staged()
  try {
    assert.deepEqual(await pairs('lead'), [
      { id: 'ag.lead', circle: 'ag' },
      { id: 'brand.lead', circle: 'brand' },
      { id: 'web.lead', circle: 'web' },
    ])
    assert.deepEqual((await pairs('participant')).map((p) => p.id), ['ag.participant', 'brand.participant', 'web.participant'])

    await db.query(`INSERT INTO circle.circle (id, name) VALUES ('print', 'Print')`)
    assert.deepEqual((await pairs('lead')).map((p) => p.id), ['ag.lead', 'brand.lead', 'print.lead', 'web.lead'], 'a new circle holds every * role')

    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('secretary', '*', 'Secretary')`)
    assert.deepEqual((await pairs('secretary')).map((p) => p.id), ['ag.secretary', 'brand.secretary', 'print.secretary', 'web.secretary'], 'a new * role is every circle\'s')

    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('designer', 'web', 'Designer')`)
    assert.deepEqual(await pairs('designer'), [], 'a role of one circle is no circle\'s role')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a seat in the lead role in Web uses a mandate on Web\'s lead and not one on Brand\'s', async () => {
  await staged()
  try {
    await grant('web.lead', 'manage-project', 'web', 'm-web-lead')
    await grant('brand.lead', 'publish-post', 'brand', 'm-brand-lead')
    assert.equal(await may('manage-project', 'web'), true, 'Web\'s lead acts in Web by the mandate on Web\'s lead')
    assert.equal(await may('manage-project', 'brand'), false, 'and only where its scope covers')
    assert.equal(await may('publish-post', 'brand'), false, 'a mandate on Brand\'s lead is no seat\'s in Web')
    assert.deepEqual((await db.query('SELECT circle_person.covered($1, $2, $3) AS c', [ana, 'manage-project', day])).rows[0].c, ['web'])

    // The participant's, as held in a circle, is every seat's there alone.
    await grant('web.participant', 'read', 'own', 'm-web-read')
    await grant('brand.participant', 'comment', 'own', 'm-brand-comment')
    assert.equal(await may('read', 'web'), true)
    assert.equal(await may('comment', 'brand'), false)
  } finally {
    await db.query('ROLLBACK')
  }
})
