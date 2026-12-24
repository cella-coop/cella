// expense-file's receipt judged by core's guard of enabling, on a database
// holding the app's core, the expense and file feats and this graft: a
// receipt attached to an expense of Web's is refused while Web enables
// neither expense nor file, then while it enables expense alone, each
// refusal naming the feature and Web, and settles once it enables both,
// its entry naming the expense's circle. Run by `cella test slice
// expense-file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's attach, called with one item, answering its write's outcome.
const attach = single(api.attachExpense)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'sofia@test.example'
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
  await db.query(`DELETE FROM cella.guard WHERE op = 'expense-file:expense:attach' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(
    `INSERT INTO expense.expense (circle, id, member, day, label, category, net) VALUES ('web', 'ex-9001', $1, '2026-10-19', 'Print proofs', '606', cella.amount(15000))`,
    [actor],
  )
})

after(async () => {
  await db.end()
})

test("a receipt is attached to an expense of Web's only once Web enables expense and file", async () => {
  const c = 'web'
  assert.match(reason(await attach({ expense: 'ex-9001', file: { class: 'expense-receipt', subject: actor, name: 'ticket.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('ticket') } }, as)), refusal('expense', c, 'no feature'))
  await enable(c, 'expense')
  assert.match(reason(await attach({ expense: 'ex-9001', file: { class: 'expense-receipt', subject: actor, name: 'ticket.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('ticket') } }, as)), refusal('file', c, 'expense'))
  await enable(c, 'file')
  const out = await attach({ expense: 'ex-9001', file: { class: 'expense-receipt', subject: actor, name: 'ticket.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('ticket') } }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
