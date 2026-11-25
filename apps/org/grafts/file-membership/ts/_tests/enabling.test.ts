// file-membership's record judged by core's guard of enabling, on a
// database holding the app's core, the file and membership feats and
// this graft: a record filed about a member of Web's is refused while Web
// enables no file, naming the feature and Web, membership needing no
// enabling, and settles once it enables files, its entry naming the
// member's circle. Run by `cella test slice file-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { attach } from '../src/api/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const actor = 'camille@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string) =>
  new RegExp(`^${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'file-membership:member:attach' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('lea@test.example', 'Léa') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (circle, address, status, since, shares) VALUES ('web', 'lea@test.example', 'active', '2022-01-10', 20)`,
  )
})

after(async () => {
  await db.end()
})

test("a record is filed about a member of Web's only once Web enables files", async () => {
  const c = 'web'
  assert.match(reason(await attach({ member: 'lea@test.example', file: { class: 'profile', subject: 'lea@test.example', name: 'photo.png', type: 'image/png', bytes: new TextEncoder().encode('photo') } }, as)), refusal('file', c, 'no feature'))
  await enable(c, 'file')
  const out = await attach({ member: 'lea@test.example', file: { class: 'profile', subject: 'lea@test.example', name: 'photo.png', type: 'image/png', bytes: new TextEncoder().encode('photo') } }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
