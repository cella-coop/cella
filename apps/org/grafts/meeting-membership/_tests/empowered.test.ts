// meeting-membership's attendance recorded, judged by core's guard of
// the power, on a database holding the app's core, the meeting and
// membership feats and this graft: the write names the meeting's circle,
// read from the meeting, and the guard judges it over that circle, so
// attendance at a meeting of Web's is recorded under a mandate of
// keep-minutes scoped to Web, and refused under one scoped to Brand or
// to the root. Run by `cella test slice meeting-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Called, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { recordAttendance } from '../server/api/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
// A call of one, its item refused or applied.
const record = (input: Parameters<typeof recordAttendance>[0][number], deps: Deps) => recordAttendance([input], deps)
const reason = (out: Called<unknown>) => out.refused[0]?.reason ?? 'not refused: applied'

before(async () => {
  await db.connect()
  // Core's guard of the power alone judges the write: the guard of
  // enabling, and every other, is dropped, so what refuses it is the
  // scope of the actor's mandate.
  await db.query(`DELETE FROM cella.guard WHERE op = 'meeting-membership:attendance:record' AND fn <> 'circle_person.empowered(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ('yusuf@test.example', 'Yusuf'), ('hugo@test.example', 'Hugo'), ('camille@test.example', 'Camille')`)
  // The root's seats count for its active members alone.
  await db.query(`INSERT INTO membership.member (address, status, since, shares) VALUES ('camille@test.example', 'active', '2022-01-10', 20)`)
  await db.query(
    `INSERT INTO circle.role (id, circle, name) VALUES ('web-ops', 'web', 'Web ops'), ('brand-ops', 'brand', 'Brand ops'), ('root-ops', circle.assembly(), 'Root ops')`,
  )
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-ops', circle.assembly(), 'keep-minutes', 'm-2026-101/1', '2026-01-01', 'web'),
       ('brand-ops', circle.assembly(), 'keep-minutes', 'm-2026-101/2', '2026-01-01', 'brand'),
       ('root-ops', circle.assembly(), 'keep-minutes', 'm-2026-101/3', '2026-01-01', circle.assembly())`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('web', 'yusuf@test.example', 'web-ops'), ('brand', 'hugo@test.example', 'brand-ops'), (circle.assembly(), 'camille@test.example', 'root-ops')`,
  )
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('lea@test.example', 'Léa') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (address, status, since, shares) VALUES ('lea@test.example', 'active', '2022-01-10', 20)`,
  )
  await db.query(`INSERT INTO meeting.meeting (id, circle, title, at) VALUES ('web-2026-10-26', 'web', 'Web weekly', '2026-10-26 10:00')`)
})

after(async () => {
  await db.end()
})

test("attendance at a meeting of Web's is recorded under a mandate scoped to Web, never one scoped to Brand or the root", async () => {
  const input = { meeting: 'web-2026-10-26', member: 'lea@test.example', status: 'present' as const }
  assert.match(reason(await record(input, as('hugo@test.example'))), /^the actor holds keep-minutes by no mandate covering web's records: mandate \d+ grants it to brand-ops in brand over brand's records/)
  assert.match(reason(await record(input, as('camille@test.example'))), /^the actor holds keep-minutes by no mandate covering web's records: mandate \d+ grants it to root-ops in ag over ag's records/)
  const out = await record(input, as('yusuf@test.example'))
  assert.notEqual(out.entry, null, reason(out))
  assert.equal(out.applied[0]?.circle, 'web')
})
