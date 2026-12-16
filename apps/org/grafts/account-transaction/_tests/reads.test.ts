// The trial balance reads each end as its reader, on a database holding
// the app's core, the account and transaction feats and this graft: it
// reads the chart and the journal through their published queries, so a
// member reads her own capital account and the line on it, and not the
// bank's account the coop holds, which she reads in no circle; and one
// who reads neither reads no row of either. The slice's other tests share
// the database, so this one keeps to accounts and a month of its own.
// Run by `cella test slice account-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@test.example'
const bob = 'bob@test.example'

// The trial balance's rows of this test's accounts, as `actor` reads
// them on the app's role.
async function balance(actor: string) {
  await db.query('BEGIN')
  await db.query('SET LOCAL ROLE cella_app')
  await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
  const { rows } = await db.query<{ code: string; balance: string }>(
    `SELECT code, balance FROM account_transaction.balance WHERE code IN ('1019', '10191', '5129') ORDER BY code`,
  )
  await db.query('COMMIT')
  return rows.map((r) => [r.code, Number(r.balance)])
}

before(async () => {
  await db.connect()
  await db.query(
    `INSERT INTO account.account (code, label, kind, parent, holder) VALUES
       ('1019', 'Members'' capital', 'equity', NULL, NULL), ('10191', 'Capital: Ana', 'equity', '1019', $1), ('5129', 'Second bank', 'asset', NULL, NULL)`,
    [ana],
  )
  await db.query(`INSERT INTO account.period (month) VALUES ('2027-03')`)
  await db.query('BEGIN')
  const { rows } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ('2027-03-02', 'slice') RETURNING id`)
  await db.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount) VALUES
       ($1, 1, '5129', 'debit', cella.amount(500_00)), ($1, 2, '10191', 'credit', cella.amount(500_00))`,
    [rows[0].id],
  )
  await db.query('COMMIT')
})

after(async () => {
  await db.end()
})

test('the trial balance reads each account and its lines as its reader: Ana her own capital and not the bank, Bob neither', async () => {
  const whole = (await db.query<{ code: string; balance: string }>(
    `SELECT code, balance FROM account_transaction.balance WHERE code IN ('1019', '10191', '5129') ORDER BY code`,
  )).rows.map((r) => [r.code, Number(r.balance)])
  assert.deepEqual(whole, [['1019', 0], ['10191', -500_00], ['5129', 500_00]], 'read whole, every account and its line')
  assert.deepEqual(await balance(ana), [['10191', -500_00]], 'Ana reads her own capital account and its line, and neither the coop\'s parent account nor its bank')
  assert.deepEqual(await balance(bob), [], 'Bob, in no circle and holding nothing, reads no row of either')
})
