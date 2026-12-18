// Minutes show to a reader of either end, the other as Restricted, on a
// database holding the app's core, the document and meeting feats and
// this graft: Hall's meeting is minuted in Desk's document. A meeting's
// minutes and the meeting a document minutes, read as a reader of Hall
// alone, show the document as Restricted, as a reader of Desk alone
// show the meeting as Restricted, and as a reader of both show each
// whole. The slice's other tests share the database, so this one keeps
// to circles, people, a meeting and a document of its own. Run by
// `cella test slice document-meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { onDocument, onMeeting } from '../server/drivers/pg/minutes.ts'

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

const minutes = (actor: string) => reading(actor, async () => (await onMeeting(db, ['reads-hall-2026-11-02']))[0].minutes)
const meeting = (actor: string) => reading(actor, async () => (await onDocument(db, ['reads-desk-minutes']))[0].of)

before(async () => {
  await db.connect()
  // Hall's meeting minuted in Desk's document, and a reader of each
  // circle and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-hall', 'Hall'), ('reads-desk', 'Desk')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Hall reader'), ($2, 'Desk reader'), ($3, 'Both reader')`, [hall, desk, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-hall-eye', 'reads-hall', 'Hall eye'), ('reads-desk-eye', 'reads-desk', 'Desk eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-hall-eye', circle.assembly(), 'read', 'm-2026-311/1', '2026-01-01', 'reads-hall'),
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-311/2', '2026-01-01', 'reads-desk')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-hall', $1, 'reads-hall-eye'), ('reads-desk', $2, 'reads-desk-eye'),
       ('reads-hall', $3, 'reads-hall-eye'), ('reads-desk', $3, 'reads-desk-eye')`,
    [hall, desk, both],
  )
  await db.query(`INSERT INTO meeting.meeting (id, circle, title, at) VALUES ('reads-hall-2026-11-02', 'reads-hall', 'Hall meeting', '2026-11-02 18:00')`)
  await db.query(`INSERT INTO document.document (id, circle, title) VALUES ('reads-desk-minutes', 'reads-desk', 'Hall minutes')`)
  await db.query(`INSERT INTO document_meeting.minutes (meeting, document) VALUES ('reads-hall-2026-11-02', 'reads-desk-minutes')`)
})

after(async () => {
  await db.end()
})

test('a reader of the meeting alone reads its minutes as Restricted, their document, title and draft never', async () => {
  assert.deepEqual(await minutes(hall), { document: null, title: null, draft: null, versions: null, latest: null, adopted: null })
  assert.equal(await meeting(hall), null, 'a document they do not read names them no meeting')
})

test('a reader of the document alone reads the meeting it minutes as Restricted, its id and title never', async () => {
  assert.deepEqual(await meeting(desk), { id: null, title: null, circle: null, at: null, status: null })
  assert.equal(await minutes(desk), null, 'a meeting they do not read shows them no minutes')
})

test('a reader of both ends reads the minutes whole', async () => {
  const m = await minutes(both)
  assert.deepEqual(m && [m.document, m.title, m.versions, m.latest, m.adopted], ['reads-desk-minutes', 'Hall minutes', 0, null, null])
  assert.deepEqual(await meeting(both), { id: 'reads-hall-2026-11-02', title: 'Hall meeting', circle: 'reads-hall', at: '2026-11-02T18:00', status: 'scheduled' })
})
