// The freeze judged by `account.freezes`, on a database holding the app's
// core and this feat: a freeze changes accounts of one circle, so the
// circle its payload names covers every account it froze. A holder with
// accounts in two circles is refused, naming them, and nothing is frozen;
// once all are in one, the freeze settles naming that circle; a payload
// naming another circle is refused; a holder who holds no account is
// refused before any payload is built, and one whose accounts are frozen
// already, by the guard. Run by `cella test slice account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { freeze } from '../server/api/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const ana = 'ana@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const frozen = async () =>
  (await db.query<{ code: string }>('SELECT code FROM account.account WHERE holder = $1 AND frozen ORDER BY code', [ana])).rows.map((r) => r.code)

before(async () => {
  await db.connect()
  // The account feat's guard of the freeze alone judges it: every other
  // guard on it, the power's and enabling's among them, is dropped, so
  // what refuses it is the circles of the accounts it froze.
  await db.query(`DELETE FROM cella.guard WHERE op = 'account:account:freeze' AND fn <> 'account.freezes(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(
    `INSERT INTO account.account (circle, code, label, kind, parent, holder) VALUES
       ('web', '9013', 'Capital', 'equity', NULL, NULL),
       ('web', '901301', 'Capital — Ana', 'equity', '9013', $1),
       ('brand', '901302', 'Capital — Ana, Brand', 'equity', '9013', $1)`,
    [ana],
  )
})

after(async () => {
  await db.end()
})

test('a holder with accounts in two circles is refused, naming them, and nothing is frozen', async () => {
  assert.match(
    reason(await freeze({ holder: ana }, as)),
    /^ana@test\.example holds accounts in brand, web: a freeze changes accounts of one circle, so the circle it names covers them all$/,
  )
  assert.deepEqual(await frozen(), [])
})

test('with every account in one circle, the freeze settles naming it', async () => {
  await db.query(`UPDATE account.account SET circle = 'web' WHERE code = '901302'`)
  const out = await freeze({ holder: ana }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
  assert.deepEqual(out.state === 'settled' && out.value.accounts, ['901301', '901302'])
  assert.deepEqual(await frozen(), ['901301', '901302'])
})

test('a freeze naming another circle than its accounts\' is refused', async () => {
  const { rows } = await db.query<{ r: string | null }>('SELECT account.freezes($1) AS r', [{ holder: ana, accounts: ['901301', '901302'], circle: 'brand' }])
  assert.equal(rows[0].r, 'the freeze names brand, and the accounts ana@test.example holds are of web')
  const unnamed = await db.query<{ r: string | null }>('SELECT account.freezes($1) AS r', [{ holder: ana, accounts: ['901301', '901302'] }])
  assert.equal(unnamed.rows[0].r, 'the freeze names no circle, and the accounts ana@test.example holds are of web')
})

test('a holder who holds no account is refused before any payload; one whose accounts are frozen, by the guard', async () => {
  assert.equal(reason(await freeze({ holder: 'noa@test.example' }, as)), 'noa@test.example holds no account to freeze')
  assert.equal(reason(await freeze({ holder: ana }, as)), 'the freeze names other accounts than those ana@test.example holds')
})
