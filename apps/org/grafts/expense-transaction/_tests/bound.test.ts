// expense-transaction's posting judged by core's guard of the power over
// every circle it changes or binds, on a database holding the app's
// core, the expense and transaction feats and this graft: an expense's approval and its reimbursement
// each bind the entry they post, so beside approve-expense or reimburse-expense over the
// expense's circle each needs post-approved over the same circle, the
// expense's, never the entry's own, the books'; `unbound`, what the guard
// asks of every end past the expense's own, refuses each, naming the
// expense's circle, while the actor holds no post-approved there, or holds
// it over another circle alone, and lets each once they hold it there.
// Holding it reads no line of the books. An event of no amount posts no
// entry and binds none, and an entry not there is refused as such. The
// slice's other tests share the database, so this one keeps to circles,
// people, records and entries of its own. Its guards refuse a write naming another
// expense's entry, in another circle, its own other event's, or none.
// Run by `cella test slice expense-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'bound-ana@test.example'
const day = '2027-01-05'
let entry = ''
// The entry of its other event, posted by expense:expense:reimburse.
let second = ''

// Why the actor may not bind what a write of `op` binds past its expense,
// its payload naming `posted` as the entry it posts, as core's guard on
// the power asks it.
const unbound = async (op: string, posted: string | null) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [ana, op, { expense: 'ex-8901', entry: posted }, day])).rows[0].why

// The entry a write of `op` posts: its own event's.
const own = (op: string) => (op === 'expense:expense:reimburse' ? second : entry)

// How many of the entry's lines the actor reads, on the app's role, in a
// transaction rolled back.
async function seen() {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [ana])
    return (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM transaction.line WHERE entry = $1', [entry])).rows[0].n
  } finally {
    await db.query('ROLLBACK')
  }
}

// The assembly grants Desk's lead post-approved over `scope`.
const grant = async (scope: string, n: number) =>
  db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('bound-desk-lead', circle.assembly(), 'post-approved', $1, '2027-01-01', $2)`,
    [`m-2027-901/${n}`, scope],
  )

// An entry of the books' circle, balanced at commit, linked to what it
// posts by `link`, given its id.
async function booked(label: string, link: string) {
  await db.query('BEGIN')
  const id = (await db.query<{ id: string }>(`INSERT INTO transaction.entry (circle, date, label) VALUES ('bound-books', '2027-01-05', $1) RETURNING id`, [label])).rows[0].id
  await db.query(
    `INSERT INTO transaction.line (circle, entry, n, account, side, amount) VALUES
       ('bound-books', $1, 1, '606', 'debit', cella.amount(120_00)), ('bound-books', $1, 2, '401', 'credit', cella.amount(120_00))`,
    [id],
  )
  await db.query('COMMIT')
  await db.query(link, [id])
  return id
}

// Why a guard of this graft refuses a write of `record`'s naming `named`
// as the entry it posted.
const judged = async (fn: string, record: string, named: string | null) =>
  (await db.query<{ why: string | null }>(`SELECT ${fn}($1::jsonb) AS why`, [{ expense: record, entry: named }])).rows[0].why

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('bound-desk', 'Desk'), ('bound-other', 'Other'), ('bound-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana')`, [ana])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('bound-desk-lead', 'bound-desk', 'Desk lead')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('bound-desk-lead', circle.assembly(), 'approve-expense', 'm-2027-901/1', '2027-01-01', 'bound-desk'),
       ('bound-desk-lead', circle.assembly(), 'reimburse-expense', 'm-2027-901/2', '2027-01-01', 'bound-desk')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('bound-desk', $1, 'bound-desk-lead')`, [ana])
  // Desk's expense, another member's, approved.
  await db.query(
    `INSERT INTO expense.expense (circle, id, member, day, label, category, net, status, submitted, decided, decider)
     VALUES ('bound-desk', 'ex-8901', 'hugo@test.example', '2027-01-04', 'Paper', '606', cella.amount(120_00),
             'approved', '2027-01-04', '2027-01-05', 'ana@test.example')`,
  )
  // The entries its events post, kept by the books' circle, and the
  // postings linking them.
  entry = await booked('Bound ex-8901', `INSERT INTO expense_transaction.posting (entry, expense, event) VALUES ($1, 'ex-8901', 'charge')`)
  second = await booked('Bound ex-8901 payment', `INSERT INTO expense_transaction.posting (entry, expense, event) VALUES ($1, 'ex-8901', 'payment')`)
})

after(async () => {
  await db.end()
})

test("an expense's approval and its reimbursement bind the entry they post, so each needs post-approved over the expense's circle, and holding it reads no line", async () => {
  const before = await seen()
  for (const op of ['expense:expense:approve', 'expense:expense:reimburse']) {
    assert.match((await unbound(op, own(op))) ?? '', new RegExp(`^${op} binds a record of bound-desk: the actor holds no mandate for post-approved over bound-desk's records`))
  }
  // Held over another circle alone, it does not reach the expense's.
  await grant('bound-other', 8)
  for (const op of ['expense:expense:approve', 'expense:expense:reimburse']) {
    assert.match((await unbound(op, own(op))) ?? '', new RegExp(`^${op} binds a record of bound-desk: the actor holds post-approved by no mandate covering bound-desk's records`))
  }
  await grant('bound-desk', 9)
  for (const op of ['expense:expense:approve', 'expense:expense:reimburse']) {
    assert.equal(await unbound(op, own(op)), null)
    assert.equal(await unbound(op, null), null)
    assert.match((await unbound(op, 'je-404')) ?? '', new RegExp(`^${op} binds a record that is not there`))
  }
  assert.equal(await seen(), before)
  assert.equal(before, 0)
})

test("the guards hold the entry a write names to its own expense's event, so it binds no other record's entry: another circle's, its other event's, or none", async () => {
  // Another circle's expense, posted for the same event.
  await db.query(
    `INSERT INTO expense.expense (circle, id, member, day, label, category, net, status, submitted, decided, decider)
     VALUES ('bound-other', 'ex-8902', 'hugo@test.example', '2027-01-04', 'Paper', '606', cella.amount(120_00),
             'approved', '2027-01-04', '2027-01-05', 'ana@test.example')`,
  )
  const elsewhere = await booked('Bound ex-8902', `INSERT INTO expense_transaction.posting (entry, expense, event) VALUES ($1, 'ex-8902', 'charge')`)
  assert.match((await judged('expense_transaction.charged', 'ex-8901', elsewhere)) ?? '', new RegExp(`^the write names ${elsewhere}, not ${entry}, the entry ex-8901's charge posted\\. Name the entry the event posted\\.$`))
  assert.match((await judged('expense_transaction.paid', 'ex-8901', entry)) ?? '', new RegExp(`^the write names ${entry}, not ${second}, the entry ex-8901's payment posted\\.`))
  assert.match((await judged('expense_transaction.charged', 'ex-8901', null)) ?? '', new RegExp(`^the write names none, not ${entry}, `))
  // Naming its own event's entry, the write is judged on past it.
  assert.doesNotMatch((await judged('expense_transaction.charged', 'ex-8901', entry)) ?? '', /^the write names /)
  assert.doesNotMatch((await judged('expense_transaction.paid', 'ex-8901', second)) ?? '', /^the write names /)
  assert.doesNotMatch((await judged('expense_transaction.charged', 'ex-8902', elsewhere)) ?? '', /^the write names /)
})
