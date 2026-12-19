// The circle each capital write names, on a database holding the app's
// core, the account, member and transaction feats, account-membership,
// account-transaction and this graft: Hugo holds two capital accounts, in
// Brand and in Web, his subscription's in Web. A payment in names the
// circle of the account it credits, his subscription's, never the first
// he holds; one with no subscription is refused before any payload; and
// his withdrawal, which empties every capital account he holds, is
// refused by `withdraws`, naming the circles, as a withdrawal changes
// accounts of one circle. Run by `cella test slice
// account-membership-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Write } from '@cella/org-db'
import { paying, withdrawing } from '@cella/org-graft-account-membership-transaction/api'

const db = new pg.Client()
const hugo = 'hugo@lanterne.example'

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
// A write's state, then its guard on the payload it submits, as the
// notary would judge it, in one transaction left open for the test.
// The slice's tests write below the notary, so no device signs.
async function judged<T>(w: Write<T>, guard: string) {
  await db.query('BEGIN')
  const value = await w.state(db, {} as never)
  const payload = w.payload(value)
  const { r } = await one<{ r: string | null }>(`SELECT ${guard}($1) AS r`, [payload])
  return { value, payload, r }
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-31'`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(
    `INSERT INTO account.account (code, label, kind, cash) VALUES
       ('1012', 'Capital called', 'equity', false), ('1013', 'Capital', 'equity', false),
       ('4562', 'Capital owed', 'asset', false), ('4567', 'Capital to repay', 'liability', false),
       ('512', 'Bank', 'asset', true)`,
  )
  await db.query(
    `INSERT INTO account.terms (id, policy, "from", share, minimum, instalments, delay, repayments, adopted)
     VALUES ('t-2021', 't-2021', '2021-01-01', cella.amount(5000), 20, 10, 12, 3, '2021-03-01')`,
  )
  await db.query(`INSERT INTO account.period (month) VALUES ('2026-10')`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Hugo Lefèvre') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2021-03-01', 20)`,
    [hugo],
  )
  // The first he holds by code is Brand's; his subscription's is Web's.
  await db.query(
    `INSERT INTO account.account (circle, code, label, kind, parent, holder) VALUES
       ('brand', '101301', 'Capital — Hugo, Brand', 'equity', '1013', $1),
       ('web', '101302', 'Capital — Hugo', 'equity', '1013', $1)`,
    [hugo],
  )
  await db.query(
    `INSERT INTO account_membership_transaction.subscription (member, account, shares, entry, amount)
     VALUES ($1, '101302', 20, 'je-0000', cella.amount(100000))`,
    [hugo],
  )
})

after(async () => {
  await db.end()
})

test('a payment in names the circle of the account it credits, his subscription\'s, not the first he holds', async () => {
  const { value, payload, r } = await judged(paying({ member: hugo, cents: 40000 }), 'account_membership_transaction.pays')
  assert.equal(r, null)
  await db.query('COMMIT')
  assert.equal(value.circle, 'web')
  assert.equal(payload.circle, 'web')
  const credited = (await db.query(`SELECT account FROM transaction.line WHERE entry = $1 AND side = 'credit' ORDER BY n`, [value.entry])).rows.map((l) => l.account)
  assert.deepEqual(credited, ['4562', '101302'])
})

test('a payment in with no subscription is refused before any payload', async () => {
  await db.query('BEGIN')
  try {
    await assert.rejects(paying({ member: 'lou@lanterne.example', cents: 100 }).state(db, {} as never), /the member has no subscription to pay\. Pay in on a member's subscription\.$/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a withdrawal of capital accounts in two circles is refused, naming them', async () => {
  await db.query(`UPDATE membership.member SET status = 'exited', exited = cella.verdict_date(), exit = 'excluded' WHERE address = $1`, [hugo])
  const { payload, r } = await judged(withdrawing({ member: hugo, motion: 'm-2026-013' }), 'account_membership_transaction.withdraws')
  await db.query('ROLLBACK')
  assert.equal(payload.circle, 'brand')
  assert.equal(r, 'the member\'s capital accounts are in brand, web: a withdrawal changes accounts of one circle, so the circle it names covers them all. Keep the member\'s capital accounts in one circle before withdrawing them.')
})

test('in one circle, the withdrawal names it, and one naming another is refused', async () => {
  await db.query(`UPDATE account.account SET circle = 'web' WHERE code = '101301'`)
  const { payload, r } = await judged(withdrawing({ member: hugo, motion: 'm-2026-013' }), 'account_membership_transaction.withdraws')
  try {
    assert.equal(payload.circle, 'web')
    assert.equal(r, null)
    const other = await one<{ r: string | null }>('SELECT account_membership_transaction.withdraws($1) AS r', [{ ...payload, circle: 'brand' }])
    assert.equal(other.r, "the withdrawal names brand, and the member's capital accounts are of web. Name the circle of the capital accounts it withdraws.")
  } finally {
    await db.query('ROLLBACK')
  }
})
