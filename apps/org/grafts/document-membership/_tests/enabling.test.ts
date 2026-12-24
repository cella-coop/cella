// document-membership's reading judged by core's guard of enabling, on a
// database holding the app's core, the document and membership feats and
// this graft: a member marking read a version of Web's document is
// refused while Web enables no document, naming the feature and Web,
// membership needing no enabling, and settles once it enables documents,
// its entry naming the version's circle. Run by `cella test slice
// document-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { createDoc, edits } from '@cella/org-body/models'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's read, called with one item, answering its write's outcome.
const read = single(api.readVersion)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'lea@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string) =>
  new RegExp(`^${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

// Web's rules of one paragraph, saved as their first version.
const doc = createDoc()
edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text: 'Web reviews every page before it ships.' }], children: [] }])
doc.commit()

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'document-membership:version:read' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Léa') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2022-01-10', 20)`,
    [actor],
  )
  await db.query(`INSERT INTO document.document (circle, id, title) VALUES ('web', 'web-rules', 'Web''s rules')`)
  await db.query(`INSERT INTO document.version (document, n, saved, snapshot, frontier, vv) VALUES ('web-rules', 1, '2026-10-20', $1, $2, $3)`, [
    Buffer.from(doc.export({ mode: 'snapshot' })),
    JSON.stringify(doc.frontiers()),
    JSON.stringify(Object.fromEntries(doc.version().toJSON())),
  ])
})

after(async () => {
  await db.end()
})

test("a version of Web's document is marked read only once Web enables documents", async () => {
  const c = 'web'
  assert.equal((await db.query<{ circle: string }>(`SELECT circle FROM document.version WHERE id = 'web-rules@1'`)).rows[0]?.circle, c)
  assert.match(reason(await read({ version: 'web-rules@1', member: actor }, as)), refusal('document', c, 'no feature'))
  await enable(c, 'document')
  const out = await read({ version: 'web-rules@1', member: actor }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
