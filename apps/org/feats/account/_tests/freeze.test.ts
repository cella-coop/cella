// The freeze judged by `account.freezes`, on a database holding the app's
// core and this feat: a freeze changes accounts of one circle, so the
// circle its payload names covers every account it froze. A holder with
// accounts in two circles is refused, naming them, and nothing is frozen;
// once all are in one, the freeze settles naming that circle; a payload
// naming another circle is refused; a holder who holds no account is
// refused before any payload is built, and one whose accounts are frozen
// already, by the guard; an append over an account another write froze,
// handed to another holder or moved to another circle since its load is
// refused, and nothing is frozen, as the freeze's write and as the
// `freezing` a graft composes. A call freezing two holders, one who holds
// no account, is refused whole, each by its place, and freezes neither.
// The member's own freeze concerns the holder its payload names
// (`circle.whose`), and `account.owns` still asks that they are the
// actor, whatever mandate grants its power.
// Run by `cella test slice account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { freeze as freezes, freezing as composed } from '../server/handlers/freeze.ts'
import { postgres } from '../server/drivers/pg/books.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const ana = 'ana@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
// The freeze called with one item, answering its write's outcome, as the
// api binds it and over the port a test hands it.
const freeze = single(api.freeze)
const freezing = (input: { holder: string }, deps: Deps, open: Open) => single(freezes, open)(input, deps)
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const frozen = async () =>
  (await db.query<{ code: string }>('SELECT code FROM account.account WHERE holder = $1 AND frozen ORDER BY code', [ana])).rows.map((r) => r.code)
// A port whose append runs another write first, on the same transaction,
// between the load and the append.
const racing = (sql: string): Open => (tx) => {
  const port = postgres(tx)
  return {
    ...port,
    async appendFrozen(holder, accounts) {
      await tx.query(sql)
      return port.appendFrozen(holder, accounts)
    },
  }
}

before(async () => {
  await db.connect()
  // The account feat's guard of the freeze alone judges it: every other
  // guard on it, the power's and enabling's among them, is dropped, so
  // what refuses it is the circles of the accounts it froze.
  await db.query(`DELETE FROM cella.guard WHERE op = 'account:account:freeze' AND fn <> 'account.freezes(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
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
    /^the holder holds accounts in several circles, brand, web: a freeze changes accounts of one circle, so the circle it names covers them all\. Keep the holder's accounts in one circle before freezing them\.$/,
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
  assert.equal(rows[0].r, "the freeze names brand, another circle than its accounts', web. Name the circle of the accounts it freezes.")
  const unnamed = await db.query<{ r: string | null }>('SELECT account.freezes($1) AS r', [{ holder: ana, accounts: ['901301', '901302'] }])
  assert.equal(unnamed.rows[0].r, "the freeze names none, another circle than its accounts', web. Name the circle of the accounts it freezes.")
})

test('a holder who holds no account is refused before any payload; one whose accounts are frozen, by the guard', async () => {
  assert.equal(reason(await freeze({ holder: 'noa@test.example' }, as)), 'the holder holds no account to freeze')
  assert.equal(reason(await freeze({ holder: ana }, as)), 'the freeze names other accounts than those the holder holds. Name every account they hold, and no other.')
})

test('an append over an account another write froze since its load is refused, and nothing is frozen', async () => {
  const ivo = 'ivo@test.example'
  await db.query(
    `INSERT INTO account.account (circle, code, label, kind, parent, holder) VALUES
       ('web', '901303', 'Capital — Ivo', 'equity', '9013', $1), ('web', '901304', 'Capital — Ivo, again', 'equity', '9013', $1)`,
    [ivo],
  )
  assert.equal(reason(await freezing({ holder: ivo }, as, racing(`UPDATE account.account SET frozen = true WHERE code = '901303'`))), "the holder's accounts moved on since they were read")
  const { rows } = await db.query<{ code: string }>('SELECT code FROM account.account WHERE holder = $1 AND frozen', [ivo])
  assert.deepEqual(rows, [], 'the refusal rolled the other write back with it')
})

test('an append over an account handed to another holder or moved to another circle since its load is refused, and nothing is frozen', async () => {
  const eva = 'eva@test.example'
  await db.query(
    `INSERT INTO account.account (circle, code, label, kind, parent, holder) VALUES
       ('web', '901305', 'Capital — Eva', 'equity', '9013', $1), ('web', '901306', 'Capital — Eva, again', 'equity', '9013', $1)`,
    [eva],
  )
  const handed = racing(`UPDATE account.account SET holder = 'noa@test.example' WHERE code = '901306'`)
  assert.equal(reason(await freezing({ holder: eva }, as, handed)), "the holder's accounts moved on since they were read")
  const moved = racing(`UPDATE account.account SET circle = 'brand' WHERE code = '901306'`)
  assert.equal(reason(await freezing({ holder: eva }, as, moved)), "the holder's accounts moved on since they were read")
  const { rows } = await db.query<{ code: string; holder: string; circle: string; frozen: boolean }>(
    `SELECT code, holder, circle, frozen FROM account.account WHERE code IN ('901305', '901306') ORDER BY code`,
  )
  assert.deepEqual(
    rows,
    [
      { code: '901305', holder: eva, circle: 'web', frozen: false },
      { code: '901306', holder: eva, circle: 'web', frozen: false },
    ],
    'each refusal rolled the other write back with it',
  )
})

test('the freezing a graft composes refuses an append over an account handed to another holder since its load', async () => {
  const eva = 'eva@test.example'
  await db.query('BEGIN')
  await assert.rejects(
    composed(db, eva, racing(`UPDATE account.account SET holder = 'noa@test.example' WHERE code = '901306'`)),
    /the holder's accounts moved on since they were read/,
  )
  await db.query('ROLLBACK')
  const { rows } = await db.query<{ code: string }>(`SELECT code FROM account.account WHERE holder = $1 AND NOT frozen ORDER BY code`, [eva])
  assert.deepEqual(rows.map((r) => r.code), ['901305', '901306'], 'nothing was frozen, nor handed on')
})

test('a call freezing two holders, one who holds no account, is refused whole, each by its place, and freezes neither', async () => {
  const lou = 'lou@test.example'
  await db.query(`INSERT INTO account.account (circle, code, label, kind, parent, holder) VALUES ('web', '901307', 'Capital — Lou', 'equity', '9013', $1)`, [lou])
  const out = await api.freeze([{ holder: lou }, { holder: 'noa@test.example' }], as)
  assert.deepEqual(out.applied, [])
  assert.equal(out.entry, null)
  assert.deepEqual(out.refused.map((r) => r.item), [0, 1])
  assert.equal(out.refused[1].reason, 'the holder holds no account to freeze')
  assert.match(out.refused[0].reason, /^the call is atomic and item 1 was refused$/)
  const { rows } = await db.query<{ frozen: boolean }>(`SELECT frozen FROM account.account WHERE code = '901307'`)
  assert.equal(rows[0].frozen, false, 'the call froze neither')
})

test('the member\'s own freeze concerns the holder its payload names, and stays the actor\'s own whatever mandate grants it', async () => {
  const { rows } = await db.query<{ whose: string | null }>(`SELECT circle.whose('account:own:freeze', $1::jsonb) AS whose`, [JSON.stringify({ holder: ana, accounts: [], circle: 'web' })])
  assert.equal(rows[0]?.whose, ana)
  assert.deepEqual((await db.query(`SELECT fn::text AS fn FROM cella.guard WHERE op = 'account:own:freeze' AND owner = 'account' ORDER BY 1`)).rows, [{ fn: 'account.freezes(jsonb)' }, { fn: 'account.owns(jsonb)' }])
})
