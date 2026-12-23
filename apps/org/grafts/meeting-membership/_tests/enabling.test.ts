// meeting-membership's attendance recorded, judged by core's guard of
// enabling, on a database holding the app's core, the meeting and
// membership feats and this graft: the write names the meeting's circle,
// read from the meeting, and a request naming another is refused as not
// what its member signed; attendance at a meeting of Web's is refused
// while Web enables no meeting, saying the record binds a record of
// Web's, the meeting its own end, membership needing no enabling, and
// settles once it does. Run by `cella test slice meeting-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Called, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { recordAttendance } from '../server/api/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
// A call of one, its item refused or applied.
const record = (input: Parameters<typeof recordAttendance>[0][number], deps: Deps) => recordAttendance([input], deps)
const reason = (out: Called<unknown>) => out.refused[0]?.reason ?? 'not refused: applied'
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string) =>
  new RegExp(`^meeting-membership:attendance:record binds a record of ${circle}: ${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'meeting-membership:attendance:record' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ('brand', 'meeting')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('lea@test.example', 'Léa') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (address, status, since, shares) VALUES ('lea@test.example', 'active', '2022-01-10', 20)`,
  )
  await db.query(`INSERT INTO meeting.meeting (id, circle, title, at) VALUES ('web-2026-10-26', 'web', 'Web weekly', '2026-10-26 10:00')`)
})

after(async () => {
  await db.end()
})

test("attendance at a meeting of Web's is recorded only once Web enables meetings", async () => {
  const input = { meeting: 'web-2026-10-26', member: 'lea@test.example', status: 'present' as const }
  assert.match(reason(await record(input, as)), refusal('meeting', 'web', 'no feature'))
  await enable('web', 'meeting')
  const out = await record(input, as)
  assert.notEqual(out.entry, null, reason(out))
  assert.equal(out.applied[0]?.circle, 'web')
  // A request naming Brand, which enables the feature, is refused: the
  // payload names the record's own circle, which the member did not sign.
  const brand = { ...input, circle: 'brand' }
  assert.match(reason(await record(brand, as)), /^the payload's circle is not what the member signed/)
})
