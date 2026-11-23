// The interest on capital at most the rate of the capital the year's
// terms pay (loi n° 47-1775, art. 14), on a database holding the app's
// core, the account, member, patronage and transaction feats, their lower
// grafts and this graft: the rate is the capital's terms', read through
// account-patronage, or the work share's terms' for a year no capital
// terms set one, and a year no terms govern pays none. Run by `cella test
// slice account-membership-patronage-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

const guard = async (distribution: string) =>
  (await db.query<{ r: string | null }>('SELECT account_membership_patronage_transaction.interest($1) AS r', [{ distribution }])).rows[0].r
const rate = async (year: number) => Number((await db.query<{ r: string }>('SELECT account_patronage.rate($1) AS r', [year])).rows[0].r)

async function draft(id: string, year: number, surplus: number, interest: number) {
  await db.query(`INSERT INTO patronage.distribution (id, year, surplus, basis) VALUES ($1, $2, cella.amount($3), 'salary')`, [id, year, surplus])
  await db.query(
    `INSERT INTO patronage.share (distribution, kind, percent, amount) VALUES ($1, 'work', 50, cella.amount($2)), ($1, 'interest', 1, cella.amount($3))`,
    [id, surplus - interest, interest],
  )
}

async function capitalTerms(id: string, from: string, interest: number | null) {
  await db.query(
    `INSERT INTO account.terms (id, policy, "from", share, minimum, instalments, delay, repayments, interest, adopted)
     VALUES ($1, $1, $2, cella.amount(5000), 20, 10, 12, 3, $3, $2)`,
    [id, from, interest],
  )
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`INSERT INTO account.account (code, label, kind, cash) VALUES ('1013', 'Capital', 'equity', false), ('4561', 'Capital called', 'asset', false)`)
  await db.query(`INSERT INTO account.period (month) VALUES ('2026-07')`)
  // 13 000 € of capital in the journal.
  await db.query('BEGIN')
  const { rows } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ('2026-07-01', 'slice') RETURNING id`)
  await db.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, 1, '4561', 'debit', cella.amount(1300000)), ($1, 2, '1013', 'credit', cella.amount(1300000))`,
    [rows[0].id],
  )
  await db.query('COMMIT')
  // Work share terms from 2021 whose rule marked 3.5 %, and capital terms
  // from then that set no rate, as those adopted before the move do.
  await db.query(`INSERT INTO patronage.terms (id, policy, "from", salary, capital, interest, adopted) VALUES ('st-2021', 'st-2021', 2021, 100, 50, 3.5, '2021-03-01')`)
  await capitalTerms('ct-2021', '2021-03-01', null)
})

after(async () => {
  await db.end()
})

test('a year no capital terms set a rate for is capped by the work share\'s terms', async () => {
  assert.equal(await rate(2025), 3.5)
  // 448,22 € on 13 000 €, under the 455 € that 3.5 % allows.
  await draft('2025', 2025, 61_400_00, 448_22)
  assert.equal(await guard('2025'), null)
  await draft('2023', 2023, 100_000_00, 500_00)
  assert.equal(await guard('2023'), '2023\'s interest on capital of 50000 cents exceeds the 3.50 % its terms pay on 1300000 cents of capital, 45500 cents (loi 47-1775, art. 14)')
})

test('a year no terms govern pays no interest', async () => {
  assert.equal(await rate(2020), 0)
  await draft('2020', 2020, 10_000_00, 100_00)
  assert.equal(await guard('2020'), '2020\'s interest on capital of 10000 cents exceeds the 0 % its terms pay on 1300000 cents of capital, 0 cents (loi 47-1775, art. 14)')
})

test('the capital\'s terms\' rate governs once they set one, and later terms that set none fall back to the work share\'s', async () => {
  await capitalTerms('ct-2024', '2024-06-01', 2)
  assert.equal(await rate(2025), 2)
  // 2025's 448,22 € is now over the 260 € that 2 % of 13 000 € allows.
  assert.equal(await guard('2025'), '2025\'s interest on capital of 44822 cents exceeds the 2.00 % its terms pay on 1300000 cents of capital, 26000 cents (loi 47-1775, art. 14)')
  await capitalTerms('ct-2025', '2025-06-01', null)
  assert.equal(await rate(2025), 3.5)
  // A year before them still reads the work share's.
  assert.equal(await rate(2023), 3.5)
})
