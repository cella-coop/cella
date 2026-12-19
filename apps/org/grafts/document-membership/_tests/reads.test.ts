// A member's reading shows to a reader of the member, its version as
// Restricted, on a database holding the app's core, the document and
// membership feats and this graft: Yard's member Mira read Desk's rules.
// Her texts, read as a reader of Yard alone, show her reading as a
// Restricted row, as a reader of Desk alone show nothing, the member
// being none they read, and as a reader of both show the text whole. A
// member reads their own membership whatever they hold, so no reader
// here is a member. The slice's other tests share the database, so this
// one keeps to circles, people, a member and a document of its own. Run
// by `cella test slice document-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { createDoc, edits } from '@cella/org-body/models'
import { texts } from '../server/drivers/pg/texts.ts'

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

const read = (actor: string) => reading(actor, async () => (await texts(db, [mira], actor))[0].texts)

// Desk's rules of one paragraph, saved as their first version.
const doc = createDoc()
edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text: 'The desk opens at nine.' }], children: [] }])
doc.commit()

before(async () => {
  await db.connect()
  // Desk's rules, adopted, read by Yard's member, and a reader of each
  // circle and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-341/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-341/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(`INSERT INTO person.person (circle, address, name) VALUES ('reads-yard', $1, 'Mira')`, [mira])
  await db.query(`INSERT INTO membership.member (circle, address, status, since, shares) VALUES ('reads-yard', $1, 'active', '2022-01-10', 1)`, [mira])
  await db.query(`INSERT INTO document.document (circle, id, title) VALUES ('reads-desk', 'reads-desk-rules', 'Desk rules')`)
  await db.query(`INSERT INTO document.version (document, n, saved, snapshot, frontier, vv) VALUES ('reads-desk-rules', 1, '2026-10-20', $1, $2, $3)`, [
    Buffer.from(doc.export({ mode: 'snapshot' })),
    JSON.stringify(doc.frontiers()),
    JSON.stringify(Object.fromEntries(doc.version().toJSON())),
  ])
  await db.query(`INSERT INTO document.adoption (receipt, document, version, base, adopted) VALUES (9741, 'reads-desk-rules', 'reads-desk-rules@1', NULL, '2026-10-21')`)
  await db.query(`INSERT INTO document_membership.reading (version, member, read) VALUES ('reads-desk-rules@1', $1, '2026-10-22')`, [mira])
})

after(async () => {
  await db.end()
})

test('a reader of the member alone reads her reading of a version they cannot read as a Restricted row, its document and title never', async () => {
  assert.deepEqual(await read(yard), [{ id: null, document: null, title: null, version: null, adopted: null, read: '2026-10-22' }])
})

test('a reader of the document alone reads no text of a member they do not read', async () => {
  assert.deepEqual(await read(desk), [])
})

test('a reader of both ends reads the text whole', async () => {
  assert.deepEqual(await read(both), [
    { id: 'reads-desk-rules@1', document: 'reads-desk-rules', title: 'Desk rules', version: 'reads-desk-rules@1', adopted: '2026-10-21', read: '2026-10-22' },
  ])
})
