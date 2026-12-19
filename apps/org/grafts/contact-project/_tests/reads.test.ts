// A commission shows to a reader of either end, the other as Restricted,
// on a database holding the app's core, the contact and project feats
// and this graft: Desk's project is for Yard's contact. Whom it is for,
// the Client column and the contact's projects, read as a reader of Desk
// alone, show the contact as Restricted, as a reader of Yard alone show
// the project as a Restricted row, and as a reader of both show each
// whole. The slice's other tests share the database, so this one keeps
// to circles, people, a contact and a project of its own. Run by `cella
// test slice contact-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { commissioned, commissioner, contactOf } from '../server/drivers/pg/commission.ts'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'

// What `read` gives `actor` on the app's role, in a transaction rolled
// back.
async function reading<T>(actor: string, read: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return await read()
  } finally {
    await db.query('ROLLBACK')
  }
}

const client = (actor: string) => reading(actor, async () => (await commissioner(db, ['reads-desk']))[0].contact)
const column = (actor: string) =>
  reading(actor, async () => (await db.query(`SELECT id, contact, contact_id FROM (${contactOf}) x WHERE id = 'reads-desk'`)).rows)
const projects = (actor: string) => reading(actor, async () => (await commissioned(db, ['reads-yard']))[0])

before(async () => {
  await db.connect()
  // Desk's project for Yard's contact, and a reader of each circle and
  // of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-301/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-301/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(`INSERT INTO contact.contact (circle, id, name, client) VALUES ('reads-yard', 'reads-yard', 'Yard Shop', 'active')`)
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('reads-desk', 'reads-desk', 'Front desk', '2026-09-01')`)
  await db.query(`INSERT INTO contact_project.commission (project, contact) VALUES ('reads-desk', 'reads-yard')`)
})

after(async () => {
  await db.end()
})

test('a reader of the project alone reads its contact as Restricted, its id and name never', async () => {
  assert.deepEqual(await client(desk), { id: null, name: null }, 'whom it is for is Restricted, not the coop\'s own')
  assert.deepEqual(await column(desk), [{ id: 'reads-desk', contact: 'Restricted', contact_id: null }], 'the Client column names it Restricted, with no id')
  assert.deepEqual(await projects(desk), [], 'a contact they do not read lists them no project')
})

test('a reader of the contact alone reads its project as a Restricted row, its title and budget never', async () => {
  assert.equal(await client(yard), null, 'a project they do not read shows them whom it is for of none')
  assert.deepEqual(
    await projects(yard),
    [{ id: null, title: null, started: null, due: null, budget: null }],
    "the contact's project is Restricted: no id, title, day or budget",
  )
})

test('a reader of both ends reads the commission whole', async () => {
  assert.deepEqual(await client(both), { id: 'reads-yard', name: 'Yard Shop' })
  assert.deepEqual(await column(both), [{ id: 'reads-desk', contact: 'Yard Shop', contact_id: 'reads-yard' }])
  assert.deepEqual(
    (await projects(both)).map((p) => [p.id, p.title, p.started]),
    [['reads-desk', 'Front desk', '2026-09-01']],
  )
})
