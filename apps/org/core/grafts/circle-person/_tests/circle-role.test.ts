// A circle's role, alone, on a database holding only the app's core: a
// role every circle has (`*`) is a grantee as it is held in each circle,
// one row for each pair, made as a circle or a `*` role is, and a mandate
// on it is used by a seat in that role in that circle alone, as a
// circle's copy of the default bundle is, which a mandate of the
// template itself never is. Run by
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
const members = async () => (await db.query<{ id: string }>(`SELECT id FROM circle.grantee WHERE kind = 'members' ORDER BY id`)).rows.map((r) => r.id)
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
    assert.deepEqual(await members(), ['members:*', 'members:ag', 'members:brand', 'members:web'], 'each circle makes its members a grantee, beside every circle\'s')

    await db.query(`INSERT INTO circle.circle (id, name) VALUES ('print', 'Print')`)
    assert.deepEqual((await pairs('lead')).map((p) => p.id), ['ag.lead', 'brand.lead', 'print.lead', 'web.lead'], 'a new circle holds every * role')
    assert.ok((await members()).includes('members:print'), 'and its members')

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

    // A circle's members', as held in a circle, is every seat's there alone.
    await grant('members:web', 'read', 'own', 'm-web-read')
    await grant('members:brand', 'comment', 'own', 'm-brand-comment')
    assert.equal(await may('read', 'web'), true)
    assert.equal(await may('comment', 'brand'), false)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a mandate of the template lets no seat act, and a circle\'s copy of it lets that circle\'s seat act there alone', async () => {
  await staged()
  try {
    await grant('lead', 'manage-project', 'own', 'm-lead-projects')
    const template = (await db.query<{ id: string }>(`SELECT id FROM circle.mandate WHERE policy = 'm-lead-projects'`)).rows[0].id
    assert.deepEqual((await db.query('SELECT circle.bundle($1) AS b', [day])).rows[0].b.map(String), [template], 'it is the bundle')
    assert.equal(await may('manage-project', 'web'), false, 'the template alone lets Web\'s lead act nowhere')
    assert.deepEqual((await db.query('SELECT circle_person.holds($1, $2) AS h', [ana, day])).rows, [], 'and no seat holds it')

    const copies = (await db.query<{ c: { mandate: number; template: number }[] }>('SELECT circle.furnish($1, $2) AS c', ['web', day])).rows[0].c
    assert.deepEqual(copies.map((c) => String(c.template)), [template], 'Web holds one copy of it')
    assert.deepEqual(
      (await db.query(`SELECT grantee, issuer, parent, policy, scope, power FROM circle.mandate WHERE id = $1`, [copies[0].mandate])).rows,
      [{ grantee: 'web.lead', issuer: 'ag', parent: null, policy: null, scope: 'own', power: 'manage-project' }],
    )
    assert.equal(await may('manage-project', 'web'), true, 'Web\'s lead acts in Web by Web\'s copy')
    assert.equal(await may('manage-project', 'brand'), false, 'and nowhere else')
    assert.match(
      (await db.query<{ r: string }>('SELECT circle_person.why_not($1, $2, NULL, $3, $4) AS r', [ana, 'manage-project', 'brand', day])).rows[0].r,
      new RegExp(`mandate ${copies[0].mandate} grants it to lead in web over web's records`),
      'a refusal names the copy the seat holds',
    )
  } finally {
    await db.query('ROLLBACK')
  }
})
