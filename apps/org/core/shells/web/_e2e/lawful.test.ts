// The law's mandates, end to end on a seeded Lanterne, through the
// handlers: every power comes from a mandate, and what the law prescribes
// is a legal mandate the SCOP SARL's pack enacts, held by every person the
// org knows while the law stands, which no motion grants or ends
// (architecture/commands.md, "Every power from a mandate"). Thomas,
// suspended, holds nothing Lanterne grants the members of the root
// circle, his draw refused, and keeps what the law gives every person;
// reinstated, he draws again. Amina withdraws and freezes her capital,
// and with every mandate Lanterne grants ended she withdraws it by the
// law's mandate alone, as no one else may, in a transaction rolled
// back. Then the law changes: a
// release appends a row superseding the member's withdrawal from 10
// December, granting nothing, so Malik withdraws on the 9th under the old
// row, Yusuf is refused on the 10th under the new one, and the 9th still
// reads the law as it stood. What is staged around the notary, the
// suspension, the mandates ended and the new row, is undone before the
// scenario ends, so the log folds into the state it leaves. Run by
// `cella test e2e lawful`.
// covers: account account-membership-transaction membership

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as capitalApi from '@cella/org-graft-account-membership-transaction/api'
import * as accountApi from '@cella/org-account/api'
import { withdrawMember } from '@cella/org-membership/api'
import { type Borrow, type Deps, single } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'
import { reacting } from '../src/lib/server/slices.ts'

// The capital's, account's and membership's commands, each called with
// one item, answering its write's outcome.
const draw = single(capitalApi.draw)
const withdrawOwn = single(capitalApi.withdrawOwn)
const freezeOwn = single(accountApi.freezeOwn)
const withdraw = single(withdrawMember)

const su = new pg.Client()
let app: pg.Client

const amina = 'amina@lanterne.example'
const julien = 'julien@lanterne.example'
const malik = 'malik@lanterne.example'
const thomas = 'thomas@lanterne.example'
const yusuf = 'yusuf@lanterne.example'

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => reacting({ db: reader(app, actor), actor, sign: sign(actor) })
// The same deps with no reactions: a write alone, none of its effects
// following it.
const alone = (actor: string): Deps => ({ ...as(actor), react: undefined })
// A write made in a savepoint of the transaction the su connection
// holds, kept where it settles and rolled back to where it is refused.
const saved: Borrow = async (fn) => {
  await su.query('SAVEPOINT lawful')
  try {
    const out = await fn(su)
    await su.query('RELEASE SAVEPOINT lawful').catch(() => su.query('ROLLBACK TO SAVEPOINT lawful'))
    return out
  } catch (e) {
    await su.query('ROLLBACK TO SAVEPOINT lawful')
    throw e
  }
}
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? out.reason ?? '' : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}
const may = async (actor: string, power: string, day: string) =>
  (await one<{ may: boolean }>(`SELECT circle_person.may($1, $2, NULL, circle.assembly(), $3::date, $1) AS may`, [actor, power, day])).may
const lawful = async (actor: string, day: string) =>
  (await all<{ id: string }>(`SELECT id FROM circle_person.lawful($1, $2::date) WHERE power IS NOT NULL ORDER BY id`, [actor, day])).map((r) => r.id)
const balance = async (code: string) => Number((await one<{ b: string }>('SELECT balance AS b FROM account_transaction.balance WHERE code = $1', [code]))?.b ?? 0)
const balanced = async () => {
  const t = await one<{ debit: string; credit: string }>('SELECT sum(debit) AS debit, sum(credit) AS credit FROM account_transaction.balance')
  assert.equal(t.debit, t.credit, 'the trial balance agrees')
}

before(async () => {
  await su.connect()
  await on('2026-12-08')
})

after(async () => {
  await app.end()
  await su.end()
})

test('Thomas, suspended, holds nothing Lanterne grants the members of the root circle and keeps what the law gives every person; reinstated, he draws again', async () => {
  assert.equal(await may(thomas, 'draw-account', '2026-12-08'), true, 'an active member draws by the mandate Lanterne grants the members of ag')
  // The host stages the suspension around the notary, as only a superuser
  // may, and undoes it.
  await su.query('SET cella.unbound = on')
  await su.query(`UPDATE membership.member SET status = 'suspended' WHERE address = $1`, [thomas])
  try {
    for (const power of ['draw-account', 'spread-capital', 'mark-attendance', 'save-report']) {
      assert.equal(await may(thomas, power, '2026-12-08'), false, `suspended, he holds ${power} by no mandate`)
    }
    assert.equal((await draw({ member: thomas, cents: 10_00 }, as(thomas))).state, 'refused')
    const why = await one<{ r: string | null }>(`SELECT circle_person.refused($1, 'draw-account', NULL, circle.assembly(), '2026-12-08', $1) AS r`, [thomas])
    assert.match(why.r ?? '', /the actor holds no mandate for draw-account/, 'core\'s guard refuses him the power, beside the draw\'s own guard')
    const kept = await lawful(thomas, '2026-12-08')
    for (const id of ['scop-sarl-fr:erase-own-data', 'scop-sarl-fr:keep-profile', 'scop-sarl-fr:withdraw-membership']) {
      assert.ok(kept.includes(id), `the law gives him ${id} all the same`)
    }
  } finally {
    await su.query(`UPDATE membership.member SET status = 'active' WHERE address = $1`, [thomas])
    await su.query('SET cella.unbound = off')
  }
  settled(await draw({ member: thomas, cents: 10_00 }, as(thomas)))
  await balanced()
})

test('Amina, who has left, withdraws her own capital by the law\'s mandate alone, every mandate Lanterne grants ended; no one else may', async () => {
  await on('2026-12-09')
  settled(await withdraw({ member: amina }, alone(amina)))
  settled(await freezeOwn({ holder: amina }, alone(amina)))
  const held = await balance('101309')
  assert.ok(held < 0, 'her account still holds her capital')
  assert.equal((await withdrawOwn({ member: amina }, alone(julien))).state, 'refused', 'no one withdraws her capital but her')
  // Every mandate Lanterne grants is ended, staged around the notary in a
  // transaction always rolled back, a revocation standing once made; her
  // withdrawal is made inside it, in a savepoint of its own.
  await su.query('BEGIN')
  try {
    await su.query(`SET LOCAL cella.clock = '2026-12-09'`)
    await su.query('SET LOCAL cella.unbound = on')
    const ended = await all<{ id: string }>(`UPDATE circle.mandate SET revoked = '2026-12-09' WHERE revoked IS NULL RETURNING id`)
    await su.query('SET LOCAL cella.unbound = off')
    assert.ok(ended.length > 0)
    assert.equal((await one<{ n: number }>(`SELECT count(*)::int AS n FROM circle_person.holds($1, '2026-12-09')`, [amina])).n, 0, 'she holds no mandate Lanterne grants')
    assert.deepEqual(await lawful(amina, '2026-12-09'), [
      'scop-sarl-fr:erase-own-data',
      'scop-sarl-fr:keep-profile',
      'scop-sarl-fr:post-approved',
      'scop-sarl-fr:withdraw-membership',
    ])
    const inside = (actor: string): Deps => ({ db: su, borrow: saved, actor, sign: sign(actor) })
    settled(await withdrawOwn({ member: amina }, inside(amina)))
    assert.equal(await balance('101309'), 0, 'what it held moved to what is owed her')
    await balanced()
  } finally {
    await su.query('ROLLBACK')
  }
})

test('a law superseded by an appended row: Malik withdraws on the 9th under the old row, Yusuf is refused on the 10th under the new one, and the 9th reads the law as it stood', async () => {
  // A release appends the row, as the pack's migration would: the law
  // repealed from 10 December, a row granting nothing.
  await su.query('SET cella.unbound = on')
  await su.query(`SELECT policy.enact('scop-sarl-fr', 'withdraw-membership-repealed', 'person', NULL, 'holder', 'nothing, the withdrawal repealed', 'a law of 10 December 2026', '2026-12-10', NULL, 'scop-sarl-fr:withdraw-membership')`)
  await su.query('SET cella.unbound = off')
  try {
    const law = async (day: string) =>
      (await all<{ id: string; power: string | null }>(`SELECT id, power FROM circle.legal($1::date) WHERE id LIKE 'scop-sarl-fr:withdraw-membership%'`, [day]))
    assert.deepEqual(await law('2026-12-09'), [{ id: 'scop-sarl-fr:withdraw-membership', power: 'withdraw-membership' }])
    assert.deepEqual(await law('2026-12-10'), [], 'the row in force from the 10th grants nothing')
    await on('2026-12-09')
    settled(await withdraw({ member: malik }, alone(malik)))
    await on('2026-12-10')
    assert.match(reason(await withdraw({ member: yusuf }, alone(yusuf))), /the actor holds no mandate for withdraw-membership/)
    assert.equal((await one<{ status: string }>('SELECT status FROM membership.member WHERE address = $1', [yusuf])).status, 'active')
    assert.equal(await may(yusuf, 'withdraw-membership', '2026-12-09'), true, 'the day before reads the old row')
    assert.equal(await may(yusuf, 'withdraw-membership', '2026-12-10'), false, 'the day it applies reads the new one')
  } finally {
    await su.query('SET cella.unbound = on')
    await su.query(`DELETE FROM policy.legal WHERE id = 'scop-sarl-fr:withdraw-membership-repealed'`)
    await su.query('SET cella.unbound = off')
  }
})
