// document-motion's guard on a post judged by core's guard of the power
// over every circle it changes or binds, on a database holding the app's
// core, the motion and document feats and this graft: a post binds the
// document of every link it gives, so beside discuss over the motion's
// circle it needs edit-document over each linked document's; `unbound`,
// what the guard asks of every end past the motion's own, refuses it,
// naming the first document's circle the actor lacks it over, and lets it
// once they hold it. A link by a version's id binds its document's
// circle, a post linking nothing binds none, and a link naming no
// document is refused as one not there. The slice's other tests share the
// database, so this one keeps to circles, people and documents of its
// own. Run by `cella test slice document-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { createDoc, edits } from '@cella/org-body/models'

const db = new pg.Client()
const ana = 'linked-ana@test.example'
const day = '2027-02-05'
const op = 'motion:message:post'

// Why the actor may not bind what a post binds past its motion, its
// payload linking `links`, as core's guard on the power asks it.
const unbound = async (links: string[]) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [
    ana,
    op,
    { message: '1', motion: 'mo-linked', reply: null, mentions: [], links },
    day,
  ])).rows[0].why

const doc = createDoc()
edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text: 'Every page is reviewed before it ships.' }], children: [] }])
doc.commit()

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('linked-desk', 'Desk'), ('linked-shop', 'Shop')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana')`, [ana])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('linked-desk-editor', 'linked-desk', 'Desk editor'), ('linked-shop-editor', 'linked-shop', 'Shop editor')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('linked-desk-editor', circle.assembly(), 'edit-document', 'm-2027-931/1', '2027-01-01', 'linked-desk')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('linked-desk', $1, 'linked-desk-editor')`, [ana])
  await db.query(
    `INSERT INTO document.document (circle, id, title) VALUES
       ('linked-desk', 'linked-desk-rules', 'Desk rules'), ('linked-shop', 'linked-shop-card', 'Shop card')`,
  )
  await db.query(`INSERT INTO document.version (circle, document, n, saved, snapshot, frontier, vv) VALUES ('linked-shop', 'linked-shop-card', 1, '2027-01-10', $1, $2, $3)`, [
    Buffer.from(doc.export({ mode: 'snapshot' })),
    JSON.stringify(doc.frontiers()),
    JSON.stringify(Object.fromEntries(doc.version().toJSON())),
  ])
})

after(async () => {
  await db.end()
})

test("a post binds each linked document, so it needs edit-document over the document's circle", async () => {
  assert.equal(await unbound(['linked-desk-rules']), null, "the desk's rules, whose circle Ana edits the documents of")
  assert.match((await unbound(['linked-desk-rules', 'linked-shop-card'])) ?? '', new RegExp(`^${op} binds a record of linked-shop: the actor holds edit-document by no mandate covering linked-shop's records`))
  assert.match((await unbound(['linked-shop-card@1'])) ?? '', new RegExp(`^${op} binds a record of linked-shop`), "a version's link binds its document's circle")
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('linked-shop-editor', circle.assembly(), 'edit-document', 'm-2027-931/2', '2027-01-01', 'linked-shop')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('linked-shop', $1, 'linked-shop-editor')`, [ana])
  assert.equal(await unbound(['linked-desk-rules', 'linked-shop-card']), null)
  assert.equal(await unbound(['Linked-Shop-Card@1']), null)
  assert.equal(await unbound([]), null)
  assert.match((await unbound(['linked-desk-rules', 'linked-nowhere'])) ?? '', new RegExp(`^${op} binds a record that is not there`))
})
