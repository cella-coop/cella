// The split reads each statement, its terms, the capital accounts and the
// members through returns', account's and membership's published queries,
// on a database holding the app's core, the account, member and returns
// feats, account-membership and this graft: read whole, a worker's part
// splits; one who holds no circle, whose statement none is, reads no
// split. The slice's other tests share the database, so this one keeps to
// a year, its terms and a worker of its own, before theirs.
// Run by `cella test slice account-membership-returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const rhea = 'rhea@reads.example'

// The workers whose split of 2019 `actor` reads, on the app's role.
async function split(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    const { rows } = await db.query<{ worker: string }>(`SELECT worker FROM account_membership_returns.split WHERE distribution = 'r2019'`)
    return rows.map((r) => r.worker)
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-11-02'`)
  await db.query(`INSERT INTO account.terms (id, policy, "from", share, minimum, instalments, delay, repayments, adopted) VALUES ('r2019', 'r2019', '2000-01-01', cella.amount(5000), 1, 10, 12, 3, '2000-01-01')`)
  await db.query(`INSERT INTO returns.terms (id, policy, "from", salary, capital, adopted) VALUES ('r2019', 'r2019', 2019, 100, 50, '2019-03-01')`)
  await db.query(`INSERT INTO returns.distribution (id, year, surplus, basis) VALUES ('r2019', 2019, cella.amount(200000), 'salary')`)
  await db.query(`INSERT INTO returns.share (distribution, kind, percent, amount) VALUES ('r2019', 'work', 50, cella.amount(100000)), ('r2019', 'legal', 50, cella.amount(100000))`)
  await db.query(`UPDATE returns.distribution SET approved = cella.verdict_date() WHERE id = 'r2019'`)
  await db.query(
    `INSERT INTO returns.part (distribution, worker, basis, quantity, paid_in, amount) VALUES ('r2019', $1, 'salary', 1000000, 'EUR', cella.amount(100000))`,
    [rhea],
  )
})

after(async () => {
  await db.end()
})

test('the split reads each statement as its reader: read whole, Rhéa\'s part splits; one in no circle reads none', async () => {
  const whole = (await db.query<{ worker: string }>(`SELECT worker FROM account_membership_returns.split WHERE distribution = 'r2019'`)).rows.map((r) => r.worker)
  assert.deepEqual(whole, [rhea], 'read whole, Rhéa\'s part of 2019 splits')
  assert.deepEqual(await split('nobody@reads.example'), [], 'one who holds no circle, whose statement none is, reads no split')
})
