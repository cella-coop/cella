// A tabling shows to a reader of either end, the other as Restricted, on
// a database holding the app's core, the meeting and motion feats and
// this graft: an item of Hall's meeting tables Desk's motion, and an item
// of Hall's next meeting tabled it before it was removed. A meeting's
// tabled motions and a motion's meetings, read as a reader of Hall
// alone, show the motion as Restricted, as a reader of Desk alone show
// each meeting as a Restricted row, and as a reader of both show each
// whole, the removed item's meeting not at all. The slice's other tests
// share the database, so this one keeps to circles, people, meetings and
// a motion of its own. Run by `cella test slice meeting-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { onMeeting, sittings } from '../server/drivers/pg/tabled.ts'

const db = new pg.Client()
const hall = 'hall-reader@test.example'
const desk = 'desk-reader@test.example'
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

const tabled = (actor: string) => reading(actor, async () => (await onMeeting(db, ['reads-hall-2026-11-02']))[0].tabled.map(({ title, motion }) => ({ title, motion: motion && motion.id })))
const meetings = (actor: string) => reading(actor, async () => (await sittings(db, ['m-2026-321']))[0])

before(async () => {
  await db.connect()
  // An item of Hall's meeting tabling Desk's motion, one of its next
  // meeting tabling it and removed, and a reader of each circle and of
  // both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-hall', 'Hall'), ('reads-desk', 'Desk')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Hall reader'), ($2, 'Desk reader'), ($3, 'Both reader')`, [hall, desk, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-hall-eye', 'reads-hall', 'Hall eye'), ('reads-desk-eye', 'reads-desk', 'Desk eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-hall-eye', circle.assembly(), 'read', 'm-2026-321/1', '2026-01-01', 'reads-hall'),
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-321/2', '2026-01-01', 'reads-desk')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-hall', $1, 'reads-hall-eye'), ('reads-desk', $2, 'reads-desk-eye'),
       ('reads-hall', $3, 'reads-hall-eye'), ('reads-desk', $3, 'reads-desk-eye')`,
    [hall, desk, both],
  )
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline)
     VALUES ('m-2026-321', 'reads-desk', 'camille@lanterne.example', 'Open the front desk on Saturdays', 'consent', 'consent', '2026-10-26', '2026-11-23')`,
  )
  await db.query(
    `INSERT INTO meeting.meeting (id, circle, title, at) VALUES
       ('reads-hall-2026-11-02', 'reads-hall', 'Hall meeting', '2026-11-02 18:00'),
       ('reads-hall-2026-11-09', 'reads-hall', 'Hall meeting', '2026-11-09 18:00')`,
  )
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO meeting.item (meeting, pos, title) VALUES ('reads-hall-2026-11-02', 1, 'Saturdays'), ('reads-hall-2026-11-09', 1, 'Saturdays again')
     RETURNING id::text AS id`,
  )
  await db.query(
    `INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, 'reads-hall-2026-11-02', 'm-2026-321'), ($2, 'reads-hall-2026-11-09', 'm-2026-321')`,
    [rows[0].id, rows[1].id],
  )
  await db.query('DELETE FROM meeting.item WHERE id = $1', [rows[1].id])
})

after(async () => {
  await db.end()
})

test('a reader of the meeting alone reads the motion its item tables as Restricted, its id and title never', async () => {
  assert.deepEqual(await tabled(hall), [{ title: 'Saturdays', motion: null }])
  assert.deepEqual(await meetings(hall), [], 'a motion they do not read lists them no meeting')
})

test('a reader of the motion alone reads each meeting it is tabled at as a Restricted row, a removed item\'s too', async () => {
  const restricted = { meeting: null, title: null, at: null, status: null }
  assert.deepEqual(await meetings(desk), [restricted, restricted], 'they cannot tell the removed item from one standing')
  assert.deepEqual(await tabled(desk), [], 'a meeting they do not read shows them no item')
})

test('a reader of both ends reads the tabling whole, and the removed item\'s meeting not at all', async () => {
  assert.deepEqual(await tabled(both), [{ title: 'Saturdays', motion: 'm-2026-321' }])
  assert.deepEqual(await meetings(both), [{ meeting: 'reads-hall-2026-11-02', title: 'Hall meeting', at: '2026-11-02T18:00', status: 'scheduled' }])
})
