// membership-task's reads as their reader, on a database holding the
// app's core, the membership and task feats and this graft. An
// assignment shows to a reader of either end, the other as Restricted:
// Desk's task goes to a member of Yard's, so who does it, on its page
// and in the Assignee column, read as a reader of Desk alone, shows the
// member as Restricted, their address and name never; as a reader of
// Yard alone, the task's page shows them no assignee, the task being none
// they read; and as a reader of both shows the member whole. A member
// reads their own membership whatever they hold, so no reader here is
// the member. The slice's other tests share the database, so this one
// keeps to circles, people, a member and a task of its own. Run by
// `cella test slice membership-task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { assigned, assignees } from '../server/drivers/pg/assignment.ts'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'
const mira = 'reads-mira@test.example'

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

const assignee = (actor: string) => reading(actor, async () => (await assigned(db, ['t-9701']))[0].assignee)
const column = (actor: string) =>
  reading(actor, async () => (await db.query(`SELECT id, assignee, assigned FROM (${assignees}) x WHERE id = 't-9701'`)).rows)

before(async () => {
  await db.connect()
  // Desk's task given to Yard's member, and a reader of each circle and
  // of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-311/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-311/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(`INSERT INTO person.person (circle, address, name) VALUES ('reads-yard', $1, 'Mira')`, [mira])
  await db.query(`INSERT INTO membership.member (circle, address, status, since, shares) VALUES ('reads-yard', $1, 'active', '2022-01-10', 1)`, [mira])
  await db.query(`INSERT INTO task.task (circle, id, title, created) VALUES ('reads-desk', 't-9701', 'Sweep the yard', '2026-10-20')`)
  await db.query(`INSERT INTO membership_task.assignment (task, member) VALUES ('t-9701', $1)`, [mira])
})

after(async () => {
  await db.end()
})

test('a reader of the task alone reads its assignee as Restricted, their address and name never', async () => {
  assert.deepEqual(await assignee(desk), { address: null, name: null }, 'who does it is Restricted, not unassigned')
  assert.deepEqual(await column(desk), [{ id: 't-9701', assignee: 'Restricted', assigned: null }], 'the Assignee column names them Restricted, with no address')
})

test('a reader of the member alone reads no assignee of a task they do not read', async () => {
  assert.equal(await assignee(yard), null, "the task's page is none of theirs, so it shows them no assignee")
})

test('a reader of both ends reads the assignment whole', async () => {
  assert.deepEqual(await assignee(both), { address: mira, name: 'Mira' })
  assert.deepEqual(await column(both), [{ id: 't-9701', assignee: 'Mira', assigned: mira }])
})

test('read whole, as no reader at all, the assignment reads through circle.linked whole', async () => {
  assert.deepEqual((await assigned(db, ['t-9701']))[0].assignee, { address: mira, name: 'Mira' })
})
