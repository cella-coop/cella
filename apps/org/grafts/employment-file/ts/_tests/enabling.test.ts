// employment-file's record judged by core's guard of enabling, on a
// database holding the app's core, the employment and file feats and
// this graft: a record filed about a worker of Web's is refused while Web
// enables neither employment nor file, then while it enables employment
// alone, each refusal naming the feature and Web, and settles once it
// enables both, its entry naming the worker's circle. Run by `cella test
// slice employment-file`.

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
  await db.query(`DELETE FROM cella.guard WHERE op = 'employment-file:worker:attach' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('ines@test.example', 'Inès Haddad') ON CONFLICT DO NOTHING)
     INSERT INTO employment.worker (circle, address, name, job, contract, start, minutes, hired)
     VALUES ('web', 'ines@test.example', 'Inès Haddad', 'junior developer', 'permanent', '2025-09-01', 2100, '2025-09-01')`,
  )
})

after(async () => {
  await db.end()
})

test("a record is filed about a worker of Web's only once Web enables employment and file", async () => {
  const c = 'web'
  assert.match(reason(await attach({ worker: 'ines@test.example', file: { class: 'payroll', subject: 'ines@test.example', name: 'contrat.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('contrat') } }, as)), refusal('employment', c, 'no feature'))
  await enable(c, 'employment')
  assert.match(reason(await attach({ worker: 'ines@test.example', file: { class: 'payroll', subject: 'ines@test.example', name: 'contrat.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('contrat') } }, as)), refusal('file', c, 'employment'))
  await enable(c, 'file')
  const out = await attach({ worker: 'ines@test.example', file: { class: 'payroll', subject: 'ines@test.example', name: 'contrat.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('contrat') } }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
