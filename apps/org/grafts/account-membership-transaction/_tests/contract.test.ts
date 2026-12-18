// The graft's analytical contract on a database holding the app's core,
// the account, member and transaction feats, their lower grafts and this
// graft: the capital months and their contributions read each entry's
// day through transaction's contract, and are the rows the graft read
// from the journal's table before it did, read in one statement on one
// snapshot; and the analytics role reads them. Run by `cella test slice
// account-membership-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const analytics = new pg.Client({ user: 'cella_analytics' })

// An entry on `date` of two lines, its id.
async function post(date: string, cents: number): Promise<string> {
  await db.query('BEGIN')
  const { rows } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ($1, 'contract') RETURNING id`, [date])
  await db.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, 1, '512', 'debit', cella.amount($2)), ($1, 2, '455', 'credit', cella.amount($2))`,
    [rows[0].id, cents],
  )
  await db.query('COMMIT')
  return rows[0].id
}

before(async () => {
  await db.connect()
  await analytics.connect()
  await db.query(`INSERT INTO account.account (code, label, kind, cash) VALUES ('455', 'Current accounts', 'liability', false), ('512', 'Bank', 'asset', true)`)
  await db.query(`INSERT INTO account.period (month) VALUES ('2031-05') ON CONFLICT DO NOTHING`)
  // Two members pay in and one draws, in May 2031.
  const paid = await post('2031-05-03', 150_00)
  const drawn = await post('2031-05-20', 40_00)
  await db.query(
    `INSERT INTO account_membership_transaction.paid (entry, member, amount, via) VALUES ($1, 'ada@contract.example', cella.amount(10000), 'bank'), ($1, 'bo@contract.example', cella.amount(5000), 'bank')`,
    [paid],
  )
  await db.query(`INSERT INTO account_membership_transaction.draw (entry, member, amount) VALUES ($1, 'bo@contract.example', cella.amount(4000))`, [drawn])
})

after(async () => {
  await analytics.end()
  await db.end()
})

// The moves of the graft's four tables, each by its entry's month as the
// journal's table dates it: how the contract read them before.
const moves = (by: string) => `
  SELECT to_char(e.date, 'YYYY-MM') AS month, ${by} cella.minor(s.amount) AS subscribed, 0 AS paid, 0 AS drawn, 0 AS repaid
  FROM account_membership_transaction.subscription s JOIN transaction.entry e ON e.id = s.entry
  UNION ALL
  SELECT to_char(e.date, 'YYYY-MM'), ${by.replaceAll('s.', 'p.')} 0, cella.minor(p.amount), 0, 0
  FROM account_membership_transaction.paid p JOIN transaction.entry e ON e.id = p.entry
  UNION ALL
  SELECT to_char(e.date, 'YYYY-MM'), ${by.replaceAll('s.', 'd.')} 0, 0, cella.minor(d.amount), 0
  FROM account_membership_transaction.draw d JOIN transaction.entry e ON e.id = d.entry
  UNION ALL
  SELECT to_char(e.date, 'YYYY-MM'), ${by.replaceAll('s.', 'r.')} 0, 0, 0, cella.minor(r.amount)
  FROM account_membership_transaction.repayment r JOIN transaction.entry e ON e.id = r.entry`
const sums = 'sum(x.subscribed)::bigint AS subscribed, sum(x.paid)::bigint AS paid, sum(x.drawn)::bigint AS drawn, sum(x.repaid)::bigint AS repaid'
const months = `SELECT x.month, ${sums} FROM (${moves('')}) x GROUP BY x.month`
const contributions = `SELECT x.month, x.person, x.circle, ${sums} FROM (${moves('s.member AS person, s.circle,')}) x GROUP BY x.month, x.person, x.circle`

const same = async (now: string, fromTables: string) =>
  (
    await db.query<{ gone: number; gained: number }>(
      `SELECT (SELECT count(*) FROM (${fromTables} EXCEPT ALL ${now}) x)::int AS gone,
              (SELECT count(*) FROM (${now} EXCEPT ALL ${fromTables}) x)::int AS gained`,
    )
  ).rows[0]

test('the capital months and their contributions are the rows read from the journal\'s table', async () => {
  assert.deepEqual(await same('SELECT month, subscribed, paid, drawn, repaid FROM account_membership_transaction.capital_months', months), { gone: 0, gained: 0 })
  assert.deepEqual(
    await same('SELECT month, person, circle, subscribed, paid, drawn, repaid FROM account_membership_transaction.capital_months_contributions', contributions),
    { gone: 0, gained: 0 },
  )
})

test('the analytics role reads the month, summed over every member', async () => {
  const { rows } = await analytics.query(`SELECT month, subscribed::text, paid::text, drawn::text, repaid::text FROM account_membership_transaction.capital_months WHERE month = '2031-05'`)
  assert.deepEqual(rows, [{ month: '2031-05', subscribed: '0', paid: '15000', drawn: '4000', repaid: '0' }])
})
