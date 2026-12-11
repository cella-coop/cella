// The expenses alone, on a database holding only the app's core and this
// feat: an expense moves only along its lifecycle, its figures never change
// once submitted, and the guards refuse a write that did not do what it
// says; and its handlers write what evolve leaves, refusing before the
// append what its lifecycle or its rules refuse. Run by `cella test slice
// expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Acted, type Captured } from '../shared/models/index.ts'
import { approve, capture, reimburse, submit } from '../server/handlers/expense.ts'
import { postgres } from '../server/drivers/pg/expenses.ts'
import { logged } from '../server/drivers/pg/replay.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const sofia = 'sofia@lanterne.example'

const refused = async (run: () => Promise<unknown>, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(run(), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

const guard = async (fn: string, payload: object) =>
  (await db.query<{ r: string | null }>(`SELECT expense.${fn}($1) AS r`, [payload])).rows[0].r

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
})

after(async () => {
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'transaction', 'expense_membership')`)
  assert.deepEqual(rows, [])
})

test('an expense is numbered, a draft, and comes to its amount and VAT', async () => {
  const { rows } = await db.query(
    `INSERT INTO expense.expense AS e (member, day, label, category, net, vat)
     VALUES ($1, '2026-10-20', 'Train to Clairval', '6251', cella.amount(15000), cella.amount(3000))
     RETURNING e.id, e.status, expense.total(e) AS total`,
    [sofia],
  )
  assert.deepEqual(rows[0], { id: 'ex-0001', status: 'draft', total: '18000' })
})

test('an expense is owned by the circle it was spent for, the root where it names none, never by one that does not exist', async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  const { rows } = await db.query(
    `INSERT INTO expense.expense (member, day, label, category, net, circle) VALUES
       ($1, '2026-10-21', 'Train to Clairval', '6251', cella.amount(7855), 'web'),
       ($1, '2026-10-22', 'Font licence', '651', cella.amount(9000), DEFAULT)
     RETURNING label, circle`,
    [sofia],
  )
  assert.deepEqual(rows, [{ label: 'Train to Clairval', circle: 'web' }, { label: 'Font licence', circle: 'ag' }])
  await db.query('ROLLBACK')
  await assert.rejects(
    db.query(`INSERT INTO expense.expense (member, day, label, category, net, circle) VALUES ($1, '2026-10-21', 'x', '6251', cella.amount(1), 'wbe')`, [sofia]),
    /expense_circle_fkey/,
  )
})

test('an expense moves only along its lifecycle', async () => {
  await refused(
    () => db.query(`UPDATE expense.expense SET status = 'approved', decided = '2026-10-24', decider = 'hugo@lanterne.example' WHERE id = 'ex-0001'`),
    /ex-0001 is draft, and cannot become approved/,
  )
  await db.query(`UPDATE expense.expense SET status = 'submitted', submitted = '2026-10-24' WHERE id = 'ex-0001'`)
  await refused(() => db.query(`UPDATE expense.expense SET net = cella.amount(25000) WHERE id = 'ex-0001'`), /ex-0001 was submitted: its figures never change/)
  await refused(() => db.query(`UPDATE expense.expense SET status = 'draft' WHERE id = 'ex-0001'`), /ex-0001 is submitted, and cannot become draft/)
})

test('a motion names the expense\'s whole amount, made on the verdict date', async () => {
  await db.query(`UPDATE expense.expense SET status = 'approved', decided = '2026-10-24', decider = 'hugo@lanterne.example' WHERE id = 'ex-0001'`)
  // Outside a write there is no actor, so no motion is this write's.
  assert.equal(await guard('decides', { expense: 'ex-0001', amount: 18000 }), 'ex-0001 was not approved by this write')
  assert.equal(await guard('decides', { expense: 'ex-0099', amount: 1 }), 'no expense ex-0099')
  assert.equal(await guard('reimburses', { expense: 'ex-0001', amount: 18000 }), 'ex-0001 was not reimbursed by this write')
  await db.query(`UPDATE expense.expense SET status = 'reimbursed', reimbursed = '2026-10-24' WHERE id = 'ex-0001'`)
  assert.equal(await guard('reimburses', { expense: 'ex-0001', amount: 18000 }), null)
  assert.equal(await guard('reimburses', { expense: 'ex-0001', amount: 15000 }), 'ex-0001 comes to 180.00 EUR, not 150.00 EUR')
})

// The handlers, each a write signed by a member who holds its power in
// the root: a claim and each move write the expense evolve leaves, which
// its entries replay to, row for row; a move its lifecycle does not make
// and a write its rules refuse are refused before the append, and an
// append over an expense another write moved since its load is refused.
const scope = 'handlers.example'
const claimant = 'claimant@handlers.example'
const approver = 'approver@handlers.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

test('the handlers sign in as members holding their powers in the root, which enables expense', async () => {
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Claimant'), ($2, 'Approver')`, [claimant, approver])
  for (const who of [claimant, approver]) {
    await db.query(`INSERT INTO person.device (key, address, label, enrolled) VALUES (decode($1, 'hex'), $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-staff', $1, 'Staff')`, [root])
  for (const power of ['claim-expense', 'approve-expense', 'reimburse-expense']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-staff', $1, $2, $3, '2025-01-01')`, [root, power, `m-test/${power}`])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-staff'), ($1, $3, 'handlers-staff')`, [root, claimant, approver])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'expense')`, [root])
})

test('each handler writes the expense evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Captured>(await capture({ member: claimant, day: '2026-10-20', label: 'Train to Clairval', category: '6251', net: 150_00, vat: 30_00, receipt: null }, as(claimant), open))
  assert.equal(made.amount, 180_00)
  settledOf(await submit({ expense: made.expense }, as(claimant), open))
  const approved = settledOf<Acted>(await approve({ expense: made.expense }, as(approver), open))
  assert.deepEqual(approved, { expense: made.expense, circle: made.circle, currency: made.currency, amount: 180_00, day: '2026-10-24' })
  settledOf(await reimburse({ expense: made.expense }, as(approver), open))
  const base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
  const evolved = replay(await logged(db), base).get(made.expense)
  const { rows } = await db.query(
    `SELECT e.circle, e.id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.label, e.category, e.currency,
       cella.minor(e.net)::float8 AS net, cella.minor(e.vat)::float8 AS vat, e.receipt, e.status,
       to_char(e.submitted, 'YYYY-MM-DD') AS submitted, to_char(e.decided, 'YYYY-MM-DD') AS decided, e.decider,
       to_char(e.reimbursed, 'YYYY-MM-DD') AS reimbursed
     FROM expense.expense e WHERE e.id = $1`,
    [made.expense],
  )
  assert.ok(evolved?.label.commitment, 'the entry commits to the label')
  assert.deepEqual({ ...evolved, label: 'Train to Clairval', receipt: null }, rows[0])
})

test('a move its lifecycle does not make, and a write its rules refuse, are refused before the append', async () => {
  const { open, seen } = counted()
  const made = settledOf<Captured>(await capture({ member: claimant, day: '2026-10-21', label: 'Font licence', category: '626', net: 90_00, vat: null, receipt: null }, as(claimant), open))
  seen.appends = 0
  assert.equal(reason(await reimburse({ expense: made.expense }, as(approver), open)), `${made.expense} is draft, and cannot become reimbursed`)
  assert.match(reason(await submit({ expense: made.expense }, as(approver), open)), /^an expense is claimed and submitted by its member alone\. /)
  assert.match(reason(await capture({ member: claimant, day: '2026-10-21', label: 'x', category: '626', net: 1, vat: null, receipt: null }, as(approver), open)), /^an expense is claimed and submitted by its member alone\. /)
  assert.match(reason(await capture({ member: claimant, day: '2026-10-30', label: 'x', category: '626', net: 1, vat: null, receipt: null }, as(claimant), open)), /^an expense is spent on a day that has come\. /)
  settledOf(await submit({ expense: made.expense }, as(claimant), open))
  seen.appends = 0
  assert.equal(reason(await submit({ expense: made.expense }, as(claimant), open)), `${made.expense} is submitted already`)
  assert.match(reason(await approve({ expense: made.expense }, as(claimant), open)), /^a member may not decide their own expense\. /)
  assert.equal(reason(await approve({ expense: 'ex-9999' }, as(approver), open)), 'no expense ex-9999')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('an append over an expense another write moved since its load is refused', async () => {
  const made = settledOf<Captured>(await capture({ member: claimant, day: '2026-10-22', label: 'Stamps', category: '626', net: 12_00, vat: null, receipt: null }, as(claimant), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE expense.expense SET status = 'submitted', submitted = cella.verdict_date() WHERE id = $1`, [made.expense]))
  assert.equal(reason(await submit({ expense: made.expense }, as(claimant), open)), `${made.expense} moved on since it was read`)
  assert.equal((await db.query<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [made.expense])).rows[0].status, 'draft', 'the refusal rolled the other write back with it')
})
