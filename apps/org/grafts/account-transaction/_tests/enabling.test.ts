// account-transaction's carry judged by core's guard of enabling, on a
// database holding the app's core, the account and transaction feats and
// this graft: an entry carried over, the root's as every entry its write
// names no circle for, is refused while the root enables neither account
// nor transaction, then while it enables account alone, each refusal
// naming the feature and the root and saying the carry binds the account
// it opens, a record of the root's, both features naming carry-books, the
// power it binds that account by, and settles once it
// enables both, its entry naming the entry's circle. Run by `cella test
// slice account-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's carry, called with one item, answering its write's outcome.
const carry = single(api.carryEntry)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'julien@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string, bound = false) =>
  new RegExp(`^${bound ? `account-transaction:entry:carry binds a record of ${circle}: ` : ''}${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'account-transaction:entry:carry' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(`INSERT INTO account.period (month) VALUES ('2026-10') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO account.account (code, label, kind) VALUES ('401', 'Suppliers', 'liability'), ('606', 'Supplies', 'expense') ON CONFLICT DO NOTHING`)
})

after(async () => {
  await db.end()
})

test("an entry carried over is the root's, carried only once the root enables account and transaction", async () => {
  const c = (await db.query<{ a: string }>('SELECT circle.assembly() AS a')).rows[0].a
  assert.match(reason(await carry(
      { date: '2026-10-20', label: 'Carried over: paper', lines: [{ account: '6064', side: 'debit', cents: 45_00 }, { account: '401', side: 'credit', cents: 45_00 }], accounts: [{ code: '6064', label: 'Office supplies' }] },
      as,
    )), refusal('account', c, 'no feature', true))
  await enable(c, 'account')
  assert.match(reason(await carry(
      { date: '2026-10-20', label: 'Carried over: paper', lines: [{ account: '6064', side: 'debit', cents: 45_00 }, { account: '401', side: 'credit', cents: 45_00 }], accounts: [{ code: '6064', label: 'Office supplies' }] },
      as,
    )), refusal('transaction', c, 'account', true))
  await enable(c, 'transaction')
  const out = await carry(
      { date: '2026-10-20', label: 'Carried over: paper', lines: [{ account: '6064', side: 'debit', cents: 45_00 }, { account: '401', side: 'credit', cents: 45_00 }], accounts: [{ code: '6064', label: 'Office supplies' }] },
      as,
    )
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
