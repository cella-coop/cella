// The work share divided by pay and in equal parts, on a database holding
// the app's core, the returns and payslip feats and this graft: a mix of
// the two divides the pay portion among those paid that year and the
// equal portion among all with a salary in it, one hired on 15 December
// too, to the cent, a worker who left counting only the months before;
// approving makes the parts in that write, and the guard takes them, and
// refuses parts that are no longer what the year's pay gives. Run by
// `cella test slice payslip-returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { parts } from '../server/drivers/pg/parts.ts'

const db = new pg.Client()
const rows = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows as R[]
const guard = async (fn: string, payload: object) => (await db.query<{ r: string | null }>(`SELECT ${fn}($1) AS r`, [payload])).rows[0].r

// Approves a split as the returns feat's approve does: on the verdict
// date, its parts made in that write by the divisions registered.
async function approveSplit(id: string) {
  await db.query('UPDATE returns.distribution SET approved = cella.verdict_date() WHERE id = $1', [id])
  await db.query('SELECT returns.divide($1)', [id])
}

async function draft(id: string, year: number, work: number) {
  await db.query(`INSERT INTO returns.distribution (id, year, surplus, basis) VALUES ($1, $2, cella.amount($3), 'mix')`, [id, year, work * 2])
  await db.query(`INSERT INTO returns.share (distribution, kind, percent, amount) VALUES ($1, 'work', 50, cella.amount($2)), ($1, 'legal', 50, cella.amount($2))`, [id, work])
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`INSERT INTO returns.terms (id, policy, "from", salary, equal, capital, adopted) VALUES ('t-2020', 't-2020', 2020, 75, 25, 50, '2020-01-10')`)
  // Ana is paid 3 000 € all year; Ben 1 500 € from July, so 9 000 € in 2025.
  await db.query(
    `INSERT INTO payslip.salary (member, "from", gross) VALUES
       ('ana@x', '2025-01-01', cella.amount(300000)), ('ben@x', '2025-07-01', cella.amount(150000))`,
  )
  await draft('2025', 2025, 10_000_00)
})

after(async () => {
  await db.end()
})

test('only the app\'s core, the returns and payslip feats and this graft are migrated', async () => {
  assert.deepEqual(await rows(`SELECT nspname FROM pg_namespace WHERE nspname IN ('timesheet', 'membership', 'returns_timesheet')`), [])
})

test('the pay portion divides by what each was paid that year, the equal portion one part each', async () => {
  assert.deepEqual(await rows(`SELECT worker, basis, quantity, cents FROM payslip_returns.division('2025') ORDER BY basis, worker`), [
    { worker: 'ana@x', basis: 'equal', quantity: '1', cents: '125000' },
    { worker: 'ben@x', basis: 'equal', quantity: '1', cents: '125000' },
    { worker: 'ana@x', basis: 'salary', quantity: '3600000', cents: '600000' },
    { worker: 'ben@x', basis: 'salary', quantity: '900000', cents: '150000' },
  ])
  assert.deepEqual(await rows(`SELECT member, amount FROM payslip_returns.work_share WHERE distribution = '2025' ORDER BY member`), [
    { member: 'ana@x', amount: '600000' },
    { member: 'ben@x', amount: '150000' },
  ])
})

test('the shares by pay read as their reader: one who reads neither the distribution nor a worker\'s pay reads none', async () => {
  assert.deepEqual((await parts(db, ['2025']))[0].map((p) => p.member), ['ana@x', 'ben@x'])
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@x', true)`)
    assert.deepEqual(await parts(db, ['2025']), [[]])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a worker who left on 30 November counts eleven months, and one who left the year before none', async () => {
  await db.query('BEGIN')
  try {
    // Dee is paid 1 200 € until 30 November 2025; Eve left on 31 December 2024.
    await db.query(
      `INSERT INTO payslip.salary (member, "from", until, gross) VALUES
         ('dee@x', '2025-01-01', '2025-11-30', cella.amount(120000)), ('eve@x', '2023-01-01', '2024-12-31', cella.amount(200000))`,
    )
    assert.deepEqual(await rows(`SELECT member, cents FROM payslip_returns.basis(2025) ORDER BY member`), [
      { member: 'ana@x', cents: '3600000' },
      { member: 'ben@x', cents: '900000' },
      { member: 'dee@x', cents: '1320000' },
    ])
    assert.deepEqual(await rows(`SELECT worker, basis, quantity FROM payslip_returns.division('2025') ORDER BY basis, worker`), [
      { worker: 'ana@x', basis: 'equal', quantity: '1' },
      { worker: 'ben@x', basis: 'equal', quantity: '1' },
      { worker: 'dee@x', basis: 'equal', quantity: '1' },
      { worker: 'ana@x', basis: 'salary', quantity: '3600000' },
      { worker: 'ben@x', basis: 'salary', quantity: '900000' },
      { worker: 'dee@x', basis: 'salary', quantity: '1320000' },
    ])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a worker paid from 2 to 30 March and one hired on 15 December each have an equal part and none by pay', async () => {
  await db.query('BEGIN')
  try {
    // Zoe is paid 1 000 € from 2 to 30 March 2025; Fay 2 000 € from 15 December.
    await db.query(
      `INSERT INTO payslip.salary (member, "from", until, gross) VALUES
         ('zoe@x', '2025-03-02', '2025-03-30', cella.amount(100000)), ('fay@x', '2025-12-15', NULL, cella.amount(200000))`,
    )
    assert.deepEqual(await rows(`SELECT worker, basis, quantity, cents FROM payslip_returns.division('2025') ORDER BY basis, worker`), [
      { worker: 'ana@x', basis: 'equal', quantity: '1', cents: '62500' },
      { worker: 'ben@x', basis: 'equal', quantity: '1', cents: '62500' },
      { worker: 'fay@x', basis: 'equal', quantity: '1', cents: '62500' },
      { worker: 'zoe@x', basis: 'equal', quantity: '1', cents: '62500' },
      { worker: 'ana@x', basis: 'salary', quantity: '3600000', cents: '600000' },
      { worker: 'ben@x', basis: 'salary', quantity: '900000', cents: '150000' },
    ])
    await approveSplit('2025')
    assert.deepEqual(await rows(`SELECT worker, basis, cella.minor(amount) AS cents FROM returns.part WHERE distribution = '2025' AND worker IN ('fay@x', 'zoe@x') ORDER BY worker`), [
      { worker: 'fay@x', basis: 'equal', cents: '62500' },
      { worker: 'zoe@x', basis: 'equal', cents: '62500' },
    ])
    assert.equal(await guard('payslip_returns.divides', { distribution: '2025' }), null)
    assert.equal(await guard('returns.divides', { distribution: '2025' }), null)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('salaries in mixed currencies divide nothing by pay, and the approval is refused with what would fix it', async () => {
  await db.query('BEGIN')
  try {
    // Isa is paid 450 000 kr. from June 2025, beside Ana's and Ben's euros.
    await db.query(`INSERT INTO payslip.salary (member, "from", currency, gross) VALUES ('isa@x', '2025-06-01', 'ISK', cella.amount(450000))`)
    assert.deepEqual(await rows(`SELECT payslip_returns.currencies(2025) AS c`), [{ c: ['EUR', 'ISK'] }])
    assert.deepEqual(await rows(`SELECT member FROM payslip_returns.basis(2025)`), [])
    assert.deepEqual(await rows(`SELECT member FROM payslip_returns.work_share WHERE distribution = '2025'`), [])
    assert.deepEqual(await rows(`SELECT DISTINCT basis FROM payslip_returns.division('2025')`), [{ basis: 'equal' }])
    await approveSplit('2025')
    assert.equal(
      await guard('payslip_returns.divides', { distribution: '2025' }),
      '2025 divides its work share by pay, and 2025\'s salaries are in EUR and ISK: pay is compared in one currency, and foreign exchange is not yet supported. Pay every salary of 2025 in one currency.',
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a split in ISK divides by pay paid in euros: each part by pay names its pay\'s currency, never the split\'s', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE returns.distribution SET currency = 'ISK' WHERE id = '2025'`)
    assert.deepEqual(await rows(`SELECT worker, basis, quantity, paid_in FROM payslip_returns.division('2025') ORDER BY basis, worker`), [
      { worker: 'ana@x', basis: 'equal', quantity: '1', paid_in: null },
      { worker: 'ben@x', basis: 'equal', quantity: '1', paid_in: null },
      { worker: 'ana@x', basis: 'salary', quantity: '3600000', paid_in: 'EUR' },
      { worker: 'ben@x', basis: 'salary', quantity: '900000', paid_in: 'EUR' },
    ])
    assert.deepEqual(await rows(`SELECT member, basis, paid_in, currency FROM payslip_returns.work_share WHERE distribution = '2025' ORDER BY member`), [
      { member: 'ana@x', basis: '3600000', paid_in: 'EUR', currency: 'ISK' },
      { member: 'ben@x', basis: '900000', paid_in: 'EUR', currency: 'ISK' },
    ])
    await approveSplit('2025')
    assert.deepEqual(await rows(`SELECT worker, basis, paid_in FROM returns.part WHERE distribution = '2025' ORDER BY basis, worker`), [
      { worker: 'ana@x', basis: 'equal', paid_in: null },
      { worker: 'ben@x', basis: 'equal', paid_in: null },
      { worker: 'ana@x', basis: 'salary', paid_in: 'EUR' },
      { worker: 'ben@x', basis: 'salary', paid_in: 'EUR' },
    ])
    // The analytical view sums each basis's quantities by the currency
    // they were paid in, apart from the split's, and marks them so.
    assert.deepEqual(await rows(`SELECT basis, quantity, paid_in, amount, currency FROM returns.parts WHERE distribution = '2025' ORDER BY basis`), [
      { basis: 'equal', quantity: '2', paid_in: null, amount: '250000', currency: 'ISK' },
      { basis: 'salary', quantity: '4500000', paid_in: 'EUR', amount: '750000', currency: 'ISK' },
    ])
    assert.deepEqual(await rows(`SELECT col_description('returns.parts'::regclass, 4) AS money`), [{ money: 'money: paid_in' }])
    assert.equal(await guard('payslip_returns.divides', { distribution: '2025' }), null)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('approving makes the parts in that write, which both guards take', async () => {
  await approveSplit('2025')
  assert.deepEqual(await rows(`SELECT worker, basis, cella.minor(amount) AS cents FROM returns.part WHERE distribution = '2025' ORDER BY basis, worker`), [
    { worker: 'ana@x', basis: 'equal', cents: '125000' },
    { worker: 'ben@x', basis: 'equal', cents: '125000' },
    { worker: 'ana@x', basis: 'salary', cents: '600000' },
    { worker: 'ben@x', basis: 'salary', cents: '150000' },
  ])
  assert.equal(await guard('payslip_returns.divides', { distribution: '2025' }), null)
  assert.equal(await guard('returns.divides', { distribution: '2025' }), null)
})

test('parts no longer what the year\'s pay gives are refused', async () => {
  await db.query(`INSERT INTO payslip.salary (member, "from", gross) VALUES ('cleo@x', '2025-12-01', cella.amount(200000))`)
  assert.equal(await guard('payslip_returns.divides', { distribution: '2025' }), '2025\'s parts by pay and in equal parts are not its work share divided among those with a salary in 2025. Divide it again from the year\'s salaries.')
})
