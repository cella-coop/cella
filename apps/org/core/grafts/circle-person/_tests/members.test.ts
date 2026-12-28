// The members of a circle as a grantee, alone, on a database holding
// only the app's core: a mandate granted to the members of a circle is
// held by every seat in that circle, each person alone, in that circle
// alone, by a circle membership, a tenure or a role that is a member;
// one granted to the members of every circle by every seat, in its own
// circle; never by a tenure held for a record, nor by a support
// mandate; and one on the members of every circle scoped `own` is the
// template's, each circle made holding its copy. Run by
// `cella test slice circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@example.org'
const bo = 'bo@example.org'
const cy = 'cy@example.org'
const day = '2026-06-01'

const may = async (who: string, power: string, about: string | null) =>
  (await db.query<{ may: boolean }>('SELECT circle_person.may($1, $2, NULL, $3, $4) AS may', [who, power, about, day])).rows[0].may
const whyNot = async (who: string, power: string, about: string) =>
  (await db.query<{ r: string | null }>('SELECT circle_person.why_not($1, $2, NULL, $3, $4) AS r', [who, power, about, day])).rows[0].r
const grant = (grantee: string, power: string, scope: string | null, policy: string) =>
  db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES ($1, 'ag', $2, $3, $4, '2026-01-01')`,
    [grantee, power, policy, scope],
  )

// Ana is a member of Web; Bo holds Web's lead by a tenure; Cy holds the
// coordinator role, a member of Brand, so Cy sits in Brand by it. Each
// test stages them in its own transaction and rolls them back.
const staged = async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('lead', '*', 'Circle lead'), ('coordinator', 'ag', 'Coordinator') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana'), ($2, 'Bo'), ($3, 'Cy') ON CONFLICT DO NOTHING`, [ana, bo, cy])
  await db.query(`INSERT INTO circle.member (circle, person, since) VALUES ('web', $1, '2026-01-01')`, [ana])
  await db.query(`INSERT INTO circle.tenure (holder, role, circle, since) VALUES ($1, 'lead', 'web', '2026-01-01')`, [bo])
  await db.query(`INSERT INTO circle.tenure (holder, role, circle, since) VALUES ($1, 'coordinator', 'ag', '2026-01-01')`, [cy])
  await db.query(`INSERT INTO circle.member (circle, role, since) VALUES ('brand', 'coordinator', '2026-01-01')`)
}

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('a mandate on the members of Web is held by every seat in Web, a member, a tenure or a role that is one, and by no seat elsewhere', async () => {
  await staged()
  try {
    await grant('members:web', 'publish-post', null, 'm-web-members')
    assert.equal(await may(ana, 'publish-post', 'web'), true, 'a member of Web holds it')
    assert.equal(await may(bo, 'publish-post', 'brand'), true, 'Web\'s lead holds it too, its scope the whole coop')
    assert.equal(await may(cy, 'publish-post', 'brand'), false, 'a seat in Brand holds none of Web\'s members\'')
    assert.deepEqual(
      (await db.query(`SELECT h.circle FROM circle_person.holds($1, $2) h JOIN circle.mandate m ON m.id = h.mandate WHERE m.policy = 'm-web-members'`, [ana, day])).rows,
      [{ circle: 'web' }],
      'held in Web, the circle of the seat',
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a mandate on the members of every circle is held in each circle a person sits in, once for each, its own scope resolving there', async () => {
  await staged()
  try {
    await grant('members:*', 'propose', null, 'm-every-propose')
    await db.query(`INSERT INTO circle.member (circle, person, since) VALUES ('brand', $1, '2026-01-01')`, [ana])
    assert.deepEqual(
      (await db.query(`SELECT h.circle FROM circle_person.holds($1, $2) h JOIN circle.mandate m ON m.id = h.mandate WHERE m.policy = 'm-every-propose' ORDER BY 1`, [ana, day])).rows,
      [{ circle: 'brand' }, { circle: 'web' }],
    )
    assert.equal(await may(cy, 'propose', null), true, 'a role that is a member of Brand holds it there')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a tenure held for a record holds no mandate of its circle\'s members, nor does a seat ended', async () => {
  await staged()
  try {
    await grant('members:web', 'publish-post', null, 'm-web-members')
    await db.query(`SELECT cella.lets_refer('post', 'circle')`)
    await db.query(`INSERT INTO circle.tenure (holder, role, circle, held, since) VALUES ($1, 'lead', 'web', 'post/1', '2026-01-01')`, [cy])
    assert.equal(await may(cy, 'publish-post', null), false, 'Cy holds Web\'s lead for one post alone, no circle membership of Web')
    await db.query(`UPDATE circle.member SET until = '2026-05-01' WHERE person = $1`, [ana])
    assert.equal(await may(ana, 'publish-post', null), false, 'Ana\'s circle membership of Web ended')
    assert.match(
      (await whyNot(ana, 'publish-post', 'web')) ?? '',
      /grants it to the members in web, whose circle membership ended on 2026-05-01; a circle membership of web again would allow it$/,
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a refusal names the members of a circle that hold the power, and a circle membership of it as the fix', async () => {
  await staged()
  try {
    const { rows } = await grant('members:brand', 'publish-post', null, 'm-brand-members').then(() =>
      db.query<{ id: string }>(`SELECT id FROM circle.mandate WHERE policy = 'm-brand-members'`),
    )
    assert.equal(
      await whyNot(ana, 'publish-post', 'web'),
      `the actor holds no mandate for publish-post over web's records: it is held by the members of brand (mandate ${rows[0].id}, issued by ag), and a circle membership of one would allow it`,
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a mandate on the members of every circle scoped own is the template\'s: no seat holds it, and each circle\'s copy is held by its members there alone', async () => {
  await staged()
  try {
    await grant('members:*', 'read', 'own', 'm-every-read')
    const template = (await db.query<{ id: string }>(`SELECT id FROM circle.mandate WHERE policy = 'm-every-read'`)).rows[0].id
    assert.deepEqual((await db.query('SELECT circle.bundle($1) AS b', [day])).rows[0].b.map(String), [template], 'it is the bundle')
    assert.equal(await may(ana, 'read', 'web'), false, 'the template alone lets no one read')

    const copies = (await db.query<{ c: { mandate: number; template: number }[] }>('SELECT circle.furnish($1, $2) AS c', ['web', day])).rows[0].c
    assert.deepEqual(
      (await db.query(`SELECT grantee, issuer, parent, policy, scope FROM circle.mandate WHERE id = $1`, [copies[0].mandate])).rows,
      [{ grantee: 'members:web', issuer: 'ag', parent: null, policy: null, scope: 'own' }],
    )
    assert.equal(await may(ana, 'read', 'web'), true, 'Web\'s member reads Web by Web\'s copy')
    assert.equal(await may(ana, 'read', 'brand'), false, 'and nowhere else')
    assert.equal(await may(cy, 'read', 'brand'), false, 'Brand holds no copy until it is furnished')
  } finally {
    await db.query('ROLLBACK')
  }
})
