// The work share employed in shares, on a database holding the app's
// core, the account, member, returns and transaction feats, their lower
// grafts and this graft: no trigger credits a distribution, so its entry
// posts its split alone; the credit that follows it, `employing`, buys
// half of an associate's part in whole shares, in an entry of its own,
// and adds them to what the associate holds; a worker who is no associate
// is credited nothing and owed it all; and the guard takes exactly that
// credit, and refuses one posting anything beside 424 and the capital
// account, or a second for the same part. Run by `cella test slice
// account-membership-returns-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { employed, employing } from '../server/api/index.ts'

const db = new pg.Client()
const hugo = 'hugo@lanterne.example'

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
const guard = async (fn: string, payload: object) => (await one<{ r: string | null }>(`SELECT ${fn}($1) AS r`, [payload])).r
const employable = async () => (await db.query<{ member: string }>(`SELECT member FROM account_membership_returns_transaction.employable('2025')`)).rows.map((r) => r.member)
// The same, as the app reads it for `actor`, who holds no mandate here.
const employableAs = async (actor: string) => {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await db.query<{ member: string }>(`SELECT member FROM account_membership_returns_transaction.employable('2025')`)).rows.map((r) => r.member)
  } finally {
    await db.query('ROLLBACK')
  }
}
const held = async () => (await one<{ shares: number }>('SELECT shares FROM membership.member WHERE address = $1', [hugo])).shares

// An entry of the distribution's split, as returns-transaction's handler
// posts it, linked to the distribution.
async function post(): Promise<string> {
  const { rows } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES (cella.verdict_date(), 'Distribution') RETURNING id`)
  const entry = rows[0].id
  await db.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount)
     SELECT $1, row_number() OVER (), account, side, cella.amount(cents) FROM returns_transaction.lines('2025')`,
    [entry],
  )
  await db.query(`INSERT INTO returns_transaction.distribution (distribution, entry) VALUES ('2025', $1)`, [entry])
  return entry
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-11-02'`)
  await db.query(
    `INSERT INTO account.account (code, label, kind, cash) VALUES
       ('1013', 'Capital', 'equity', false), ('120', 'Result', 'equity', false), ('424', 'Work share owed', 'liability', false),
       ('1061', 'Legal reserve', 'equity', false), ('512', 'Bank', 'asset', true)`,
  )
  await db.query(`INSERT INTO account.terms (id, policy, "from", share, minimum, instalments, delay, repayments, adopted) VALUES ('t-2021', 't-2021', '2021-01-01', cella.amount(5000), 20, 10, 12, 3, '2021-03-01')`)
  await db.query(`INSERT INTO returns.terms (id, policy, "from", salary, capital, adopted) VALUES ('t-2021', 't-2021', 2021, 100, 50, '2021-03-01')`)
  await db.query(`INSERT INTO account.period (month) VALUES ('2026-11')`)
  await db.query(`WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Hugo Lefèvre') ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2021-03-01', 40)`, [hugo])
  await db.query(`INSERT INTO account.account (code, label, kind, parent, holder) VALUES ('101301', 'Capital — Hugo', 'equity', '1013', $1)`, [hugo])
  // A 2025 surplus whose work share the terms divide by pay, half of an
  // associate's part in shares; its parts stand in for those a basis graft
  // makes when it is approved.
  await db.query(`INSERT INTO returns.distribution (id, year, surplus, basis) VALUES ('2025', 2025, cella.amount(346912), 'salary')`)
  await db.query(`INSERT INTO returns.share (distribution, kind, percent, amount) VALUES ('2025', 'work', 50, cella.amount(173456)), ('2025', 'legal', 50, cella.amount(173456))`)
  await db.query(`UPDATE returns.distribution SET approved = cella.verdict_date() WHERE id = '2025'`)
  await db.query(
    `INSERT INTO returns.part (distribution, worker, basis, quantity, paid_in, amount) VALUES
       ('2025', $1, 'salary', 3000000, 'EUR', cella.amount(123456)), ('2025', 'zoe@x', 'salary', 1200000, 'EUR', cella.amount(50000))`,
    [hugo],
  )
  await db.query(`UPDATE returns.distribution SET distributed = cella.verdict_date() WHERE id = '2025'`)
})

after(async () => {
  await db.end()
})

test('only the app\'s core, the feats it joins and its lower grafts are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('motion', 'payslip', 'payslip_returns') ORDER BY 1`)
  assert.deepEqual(rows, [])
})

test('no trigger credits a distribution: its entry posts the split alone, and Hugo holds what he held', async () => {
  const shares = await held()
  await db.query('BEGIN')
  const entry = await post()
  await db.query('COMMIT')
  assert.equal((await one<{ n: number }>('SELECT count(*)::int AS n FROM transaction.line WHERE entry = $1', [entry])).n, 3)
  assert.equal((await one<{ n: number }>('SELECT count(*)::int AS n FROM account_membership_returns_transaction.credit')).n, 0)
  assert.equal(await held(), shares)
  assert.equal(await guard('returns_transaction.posted', { distribution: '2025' }), null)
  assert.deepEqual(await employable(), [hugo], 'a worker who is no associate is credited nothing')
  assert.deepEqual(await employableAs(hugo), [], 'and the app reads no one of it for a reader who reads no distribution, not even themself')
})

test('the credit that follows employs half of Hugo\'s part in whole shares, in an entry of its own, and adds them to what he holds', async () => {
  const shares = await held()
  await db.query('BEGIN')
  const credited = await employing({ distribution: '2025', member: hugo, motion: 'm-1' }).state(db, {} as never)
  assert.deepEqual(
    { ...credited, entry: undefined },
    { distribution: '2025', member: hugo, motion: 'm-1', account: '101301', shares: 12, amount: 600_00, currency: 'EUR', until: '2031-06-01', entry: undefined, holds: shares + 12 },
  )
  const payload = { distribution: '2025', member: hugo, entry: credited.entry }
  assert.equal(await guard('account_membership_returns_transaction.employs', payload), null)
  await db.query('COMMIT')

  assert.deepEqual((await db.query(`SELECT account, side, cella.minor(amount) AS cents FROM transaction.line WHERE entry = $1 ORDER BY n`, [credited.entry])).rows, [
    { account: '424', side: 'debit', cents: '60000' },
    { account: '101301', side: 'credit', cents: '60000' },
  ])
  assert.deepEqual(await one(`SELECT member, account, shares, cella.minor(amount) AS cents, to_char(until, 'YYYY-MM-DD') AS until, entry FROM account_membership_returns_transaction.credit`), {
    member: hugo,
    account: '101301',
    shares: 12,
    cents: '60000',
    until: '2031-06-01',
    entry: credited.entry,
  })
  assert.equal(await held(), shares + 12)
  assert.deepEqual(await employable(), [], 'nothing is left to credit')

  await db.query('BEGIN')
  await assert.rejects(employing({ distribution: '2025', member: hugo, motion: 'm-1' }).state(db, {} as never), /the member was credited the shares of their part of 2025 already/)
  await db.query('ROLLBACK')
  await db.query('BEGIN')
  await assert.rejects(employing({ distribution: '2025', member: 'zoe@x', motion: 'm-1' }).state(db, {} as never), /the member's part of 2025 buys no shares/)
  await db.query('ROLLBACK')
  assert.equal(await guard('account_membership_returns_transaction.employs', { distribution: '2025', member: 'zoe@x', entry: credited.entry }), 'the member\'s part of 2025 buys no shares. Employ a part that buys shares.')
  assert.equal(
    await guard('account_membership_returns_transaction.employs', { distribution: '2025', member: hugo, entry: 'je-9999' }),
    'this write credited the member no shares of 2025. Credit the shares in the write that employs the part.',
  )
})

test('a credit whose entry posts anything beside 424 and the capital account is refused', async () => {
  await db.query('BEGIN')
  const { rows } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES (cella.verdict_date(), 'Forged') RETURNING id`)
  const forged = rows[0].id
  await db.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, 1, '424', 'debit', cella.amount(60000)), ($1, 2, '512', 'credit', cella.amount(60000))`,
    [forged],
  )
  await db.query(`UPDATE account_membership_returns_transaction.credit SET entry = $1 WHERE member = $2`, [forged, hugo])
  assert.equal(
    await guard('account_membership_returns_transaction.employs', { distribution: '2025', member: hugo, entry: forged }),
    `${forged} does not post exactly the shares the member's part buys. Post 424, the work share owed, debited and their capital account credited, and no other line.`,
  )
  await db.query('ROLLBACK')
})

test('what Hugo\'s part became reads the journal and the chart through their published queries as its reader: read whole, his credit is his capital\'s one movement; one in no circle reads none of it', async () => {
  const { id } = await one<{ id: string }>('SELECT id FROM returns.statement WHERE distribution = $1 AND worker = $2', ['2025', hugo])
  const [part] = await employed(db, [id])
  assert.deepEqual(part?.movements.map((m) => [m.side, m.amount, m.balance]), [['credit', 600_00, 600_00]], 'read whole, the credit of his twelve shares')
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, ['nobody@reads.example'])
    assert.deepEqual(await employed(db, [id]), [null], 'one who is no member and holds no circle reads nothing of his part')
  } finally {
    await db.query('ROLLBACK')
  }
})
