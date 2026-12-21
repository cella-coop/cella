// account-membership-transaction's capital writes judged by core's guard
// of the power over every circle they change or bind, on a database
// holding the app's core, the account, membership and transaction feats,
// their lower grafts and this graft: a payment in and a repayment each
// bind the entry they post, so beside record-receipt or repay-capital
// over the record's circle each needs record-entry over the entry's, the
// books'; `unbound`, what the guard asks of every end past the record's
// own, refuses each, naming the books' circle, while the actor holds no
// record-entry there, and lets each once they do. A write naming no entry
// binds none, and an entry not there is refused as such. A draw and an
// associate's own withdrawal declare the member they name, no end. The
// slice's other tests share the database, so this one keeps to circles,
// people, accounts and an entry of its own. Run by `cella test slice
// account-membership-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'bound-ana@test.example'
const day = '2027-01-05'
let entry = ''

// Why the actor may not bind what a write of `op` binds past its record,
// its payload naming `posted` as the entry it posts, as core's guard on
// the power asks it.
const unbound = async (op: string, posted: string | null) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [ana, op, { member: ana, n: 1, entry: posted }, day])).rows[0].why

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('bound-desk', 'Desk'), ('bound-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana')`, [ana])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('bound-desk-treasurer', 'bound-desk', 'Desk treasurer'), ('bound-books-keeper', 'bound-books', 'Books keeper')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('bound-desk-treasurer', circle.assembly(), 'record-receipt', 'm-2027-911/1', '2027-01-01', 'bound-desk'),
       ('bound-desk-treasurer', circle.assembly(), 'repay-capital', 'm-2027-911/2', '2027-01-01', 'bound-desk')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('bound-desk', $1, 'bound-desk-treasurer')`, [ana])
  // The entry the write posts, balanced at commit, kept by the books'
  // circle, on accounts of its own.
  await db.query(
    `INSERT INTO account.account (code, label, kind) VALUES ('45691', 'Bound capital owed', 'asset'), ('45692', 'Bound capital called', 'liability')`,
  )
  await db.query(`INSERT INTO account.period (month) VALUES ('2027-01') ON CONFLICT DO NOTHING`)
  await db.query('BEGIN')
  entry = (await db.query<{ id: string }>(`INSERT INTO transaction.entry (circle, date, label) VALUES ('bound-books', '2027-01-05', 'Bound capital') RETURNING id`)).rows[0].id
  await db.query(
    `INSERT INTO transaction.line (circle, entry, n, account, side, amount) VALUES
       ('bound-books', $1, 1, '45691', 'debit', cella.amount(400_00)), ('bound-books', $1, 2, '45692', 'credit', cella.amount(400_00))`,
    [entry],
  )
  await db.query('COMMIT')
})

after(async () => {
  await db.end()
})

test("a payment in and a repayment bind the entry they post, so each needs record-entry over the books' circle", async () => {
  for (const op of ['account:capital:pay', 'account:capital:repay']) {
    assert.match((await unbound(op, entry)) ?? '', new RegExp(`^${op} binds a record of bound-books: the actor holds no mandate for record-entry over bound-books's records`))
  }
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('bound-books-keeper', circle.assembly(), 'record-entry', 'm-2027-911/9', '2027-01-01', 'bound-books')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('bound-books', $1, 'bound-books-keeper')`, [ana])
  for (const op of ['account:capital:pay', 'account:capital:repay']) {
    assert.equal(await unbound(op, entry), null)
    assert.equal(await unbound(op, null), null)
    assert.match((await unbound(op, 'je-404')) ?? '', new RegExp(`^${op} binds a record that is not there`))
  }
})

test('a draw and an associate\'s own withdrawal declare the member they name, no end', async () => {
  const { rows } = await db.query<{ op: string; member: string }>(
    `SELECT op, member FROM circle_person.unbound WHERE owner = 'account-membership-transaction' ORDER BY op`,
  )
  assert.deepEqual(rows.map((r) => [r.op, r.member]), [['account:account:draw', 'member'], ['account:own:withdraw', 'member']])
})
