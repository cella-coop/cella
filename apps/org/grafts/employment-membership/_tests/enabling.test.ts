// employment-membership's candidacy judged by core's guard of enabling,
// on a database holding the app's core, the employment and membership
// feats and this graft: a worker of Web's, who applied to join that day
// so the graft's own rules let the opening stand, opening their candidacy
// is refused while Web enables no employment, naming the feature and Web,
// membership needing no enabling, and settles once it enables it, its
// entry naming the worker's circle. Run by `cella test slice
// employment-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's open, called with one item, answering its write's outcome.
const open = single(api.openCandidacy)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'ines@test.example'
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
  await db.query(`DELETE FROM cella.guard WHERE op = 'employment-membership:candidacy:open' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Inès Haddad') ON CONFLICT DO NOTHING)
     INSERT INTO employment.worker (circle, address, name, job, contract, start, minutes, hired)
     VALUES ('web', $1, 'Inès Haddad', 'junior developer', 'permanent', '2025-09-01', 2100, '2025-09-01')`,
    [actor],
  )
  await db.query(`INSERT INTO membership.member (address, status, shares, invited, applied) VALUES ($1, 'invited', 0, '2026-10-24', '2026-10-24')`, [actor])
})

after(async () => {
  await db.end()
})

test("a worker of Web's opens their candidacy only once Web enables employment", async () => {
  const c = 'web'
  assert.match(reason(await open({ worker: actor, shares: 20 }, as)), refusal('employment', c, 'no feature'))
  await enable(c, 'employment')
  const out = await open({ worker: actor, shares: 20 }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
