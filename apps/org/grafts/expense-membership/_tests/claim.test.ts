// Whose an expense is, on a database holding the app's core, the expense
// and membership feats and this graft: each claim is named for the person
// who made it, member or not, since claiming is every employee's right
// and no guard of this graft's refuses one. Run by
// `cella test slice expense-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ('amina@x', 'Amina'), ('ines@x', 'Inès')`)
  await db.query(`INSERT INTO membership.member (address, status, since) VALUES ('amina@x', 'active', '2024-01-10'), ('ines@x', 'invited', NULL)`)
  await db.query(
    `INSERT INTO expense.expense (id, member, day, label, category, net, status, submitted, decided, decider) VALUES
       ('ex-0001', 'ines@x', '2026-10-20', 'Train to Clairval', '6251', '42', 'approved', '2026-10-21', '2026-10-22', 'amina@x')`,
  )
})

after(async () => {
  await db.end()
})

test('a claim is named for its claimant, an invited worker\'s as a member\'s, and for who decided it', async () => {
  const { rows } = await db.query('SELECT expense, name, decider_name FROM expense_membership.claim')
  assert.deepEqual(rows, [{ expense: 'ex-0001', name: 'Inès', decider_name: 'Amina' }])
})

test('a claim reads its expense as its reader, through the expense feat\'s published query: a reader in no circle, whose claim it is not, reads none', async () => {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@x', true)`)
    const { rows } = await db.query('SELECT expense FROM expense_membership.claim')
    assert.deepEqual(rows, [])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the graft\'s one guard is on the approval, a mandate\'s budget, none on the capture, and no trigger on the expenses', async () => {
  const guards = await db.query(`SELECT op FROM cella.guard WHERE owner = 'expense-membership'`)
  assert.deepEqual(guards.rows, [{ op: 'expense:expense:approve' }])
  const triggers = await db.query(`SELECT tgname FROM pg_trigger WHERE tgrelid = 'expense.expense'::regclass AND NOT tgisinternal AND tgname = 'whose'`)
  assert.deepEqual(triggers.rows, [])
})

test('a budget sums only approvals in the coop\'s base, and names the currencies of any others, never one sum across them', async () => {
  await db.query('BEGIN')
  try {
    await db.query(
      `INSERT INTO expense.expense (id, member, day, label, category, currency, net, status, submitted, decided, decider) VALUES
         ('ex-0002', 'ines@x', '2026-10-20', 'Ferry to Heimaey', '6251', 'ISK', '9000', 'approved', '2026-10-21', '2026-10-23', 'amina@x')`,
    )
    const { rows } = await db.query(
      `SELECT expense_membership.approved('amina@x', '2026-10-24', 'month') AS spent, expense_membership.unlike('amina@x', '2026-10-24', 'month') AS unlike`,
    )
    assert.deepEqual(rows, [{ spent: '42', unlike: 'ISK' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('within allows an approval only where one mandate is both clear of other currencies and within its budget, never two between them', async () => {
  await db.query('BEGIN')
  try {
    const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('approver', $1, 'Approver')`, [root])
    // A month's budget of 30 cents, which Amina's 42 in October passes,
    // and a year's of 10 000 €, which holds her ISK approval in March.
    await db.query(
      `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", budget, per) VALUES
         ('approver', $1, 'approve-expense', 'm-test/month', '2026-01-01', cella.amount(30), 'month'),
         ('approver', $1, 'approve-expense', 'm-test/year', '2026-01-01', cella.amount(1000000), 'year')`,
      [root],
    )
    await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, 'amina@x', 'approver')`, [root])
    // The guard is `allows` of the write's actor, which only a write under
    // the notary has, so its rule is judged here of Amina by name.
    const guard = await db.query<{ src: string }>(`SELECT pg_get_functiondef('expense_membership.within(jsonb)'::regprocedure) AS src`)
    assert.match(guard.rows[0].src, /expense_membership\.allows\(cella\.actor\(\)\)/)
    const within = async () => (await db.query<{ r: string | null }>(`SELECT expense_membership.allows('amina@x') AS r`)).rows[0].r
    // The year's mandate alone is within its budget, so it allows it.
    assert.equal(await within(), null)
    await db.query(
      `INSERT INTO expense.expense (id, member, day, label, category, currency, net, status, submitted, decided, decider) VALUES
         ('ex-0003', 'ines@x', '2026-03-02', 'Ferry to Heimaey', '6251', 'ISK', '9000', 'approved', '2026-03-03', '2026-03-10', 'amina@x')`,
    )
    // Now the month's is clear of krónur but over its budget, and the
    // year's within its budget but holding krónur: neither allows it.
    assert.equal(await within(), 'the approver\'s approvals this month come to 42 in minor units of EUR, beyond their approve-expense budget of 30. Have it approved by someone whose approve-expense budget allows it.')
    // A third, a month's of a euro, is both, so it allows it.
    await db.query(
      `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", budget, per) VALUES ('approver', $1, 'approve-expense', 'm-test/euro', '2026-01-01', cella.amount(100), 'month')`,
      [root],
    )
    assert.equal(await within(), null)
  } finally {
    await db.query('ROLLBACK')
  }
})
