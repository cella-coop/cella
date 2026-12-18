// The graft's analytical contract on a database holding the app's core,
// the account, member, returns and transaction feats, their lower grafts
// and this graft: `posted` sums what each distribution's entries posted
// through transaction's contract, a member's capital account into its
// parent's code through account's, and is the rows the graft read from
// the journal's and the chart's tables before it did, read in one
// statement on one snapshot; and the analytics role reads it. Run by
// `cella test slice account-membership-returns-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const analytics = new pg.Client({ user: 'cella_analytics' })

before(async () => {
  await db.connect()
  await analytics.connect()
  await db.query(`INSERT INTO account.account (code, label, kind) VALUES ('1019', 'Contract capital', 'equity'), ('4249', 'Contract work share', 'liability')`)
  await db.query(
    `INSERT INTO account.account (code, label, kind, parent, holder) VALUES
       ('101991', 'Capital — Ada', 'equity', '1019', 'ada@contract.example'), ('101992', 'Capital — Bo', 'equity', '1019', 'bo@contract.example')`,
  )
  await db.query(`INSERT INTO account.period (month) VALUES ('2032-02') ON CONFLICT DO NOTHING`)
  // A distribution's entry crediting two members' capital from the work
  // share owed.
  await db.query('BEGIN')
  const { rows: [e] } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ('2032-02-10', 'contract') RETURNING id`)
  await db.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount) VALUES
       ($1, 1, '4249', 'debit', cella.amount(30000)), ($1, 2, '101991', 'credit', cella.amount(10000)), ($1, 3, '101992', 'credit', cella.amount(20000))`,
    [e.id],
  )
  await db.query('COMMIT')
  await db.query(`INSERT INTO returns_transaction.distribution (distribution, entry) VALUES ('contract-2032', $1)`, [e.id])
})

after(async () => {
  await analytics.end()
  await db.end()
})

// `posted` as the graft read it from the tables before.
const fromTables = `SELECT x.distribution, CASE WHEN a.holder IS NULL THEN a.code ELSE a.parent END AS code,
         coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'debit'), 0)::bigint AS debit,
         coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'credit'), 0)::bigint AS credit
  FROM (
    SELECT d.distribution, d.entry FROM returns_transaction.distribution d
    UNION ALL
    SELECT c.distribution, c.entry FROM account_membership_returns_transaction.credit c
  ) x
  JOIN transaction.line l ON l.entry = x.entry
  JOIN account.account a ON a.code = l.account
  GROUP BY x.distribution, CASE WHEN a.holder IS NULL THEN a.code ELSE a.parent END`

test('what each distribution posted is the rows read from the journal\'s and the chart\'s tables', async () => {
  const now = 'SELECT distribution, code, debit, credit FROM account_membership_returns_transaction.posted'
  const { rows: [r] } = await db.query<{ gone: number; gained: number }>(
    `SELECT (SELECT count(*) FROM (${fromTables} EXCEPT ALL ${now}) x)::int AS gone,
            (SELECT count(*) FROM (${now} EXCEPT ALL ${fromTables}) x)::int AS gained`,
  )
  assert.deepEqual(r, { gone: 0, gained: 0 })
})

test('the analytics role reads it, each member\'s capital account in its parent\'s code', async () => {
  const { rows } = await analytics.query(
    `SELECT code, debit::text, credit::text FROM account_membership_returns_transaction.posted WHERE distribution = 'contract-2032' ORDER BY code`,
  )
  assert.deepEqual(rows, [
    { code: '1019', debit: '0', credit: '30000' },
    { code: '4249', debit: '30000', credit: '0' },
  ])
})
