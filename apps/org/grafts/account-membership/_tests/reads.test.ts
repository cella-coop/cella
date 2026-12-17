// Capital reads the members and their accounts through membership's and
// account's published queries, on a database holding the app's core, the
// account and member feats and this graft: read whole, a member's capital
// is there, and one who is no member and holds no circle reads no one's.
// The slice's other tests share the database, so this one keeps to a
// member and terms of its own, adopted long before theirs.
// Run by `cella test slice account-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const rhea = 'rhea@reads.example'

// The members whose capital `actor` reads, on the app's role.
async function capital(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    const { rows } = await db.query<{ member: string; shares: number }>('SELECT member, shares FROM account_membership.capital ORDER BY member')
    return rows.map((r) => [r.member, r.shares])
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-31'`)
  await db.query(
    `INSERT INTO account.terms (id, policy, "from", share, minimum, instalments, delay, repayments, adopted)
     VALUES ('reads', 'reads', '2000-01-01', cella.amount(5000), 1, 10, 12, 3, '2000-01-01')`,
  )
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Rhéa Morel') ON CONFLICT DO NOTHING)
     INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2023-01-01', 5)`,
    [rhea],
  )
})

after(async () => {
  await db.end()
})

test('capital reads each member as its reader: read whole, Rhéa\'s capital is there; one in no circle reads no one\'s', async () => {
  const whole = (await db.query<{ member: string; shares: number }>('SELECT member, shares FROM account_membership.capital WHERE member = $1', [rhea])).rows
  assert.deepEqual(whole.map((r) => [r.member, r.shares]), [[rhea, 5]], 'read whole, Rhéa\'s five shares at the share\'s value')
  assert.deepEqual(await capital('nobody@reads.example'), [], 'one who is no member and holds no circle reads no one\'s')
})
