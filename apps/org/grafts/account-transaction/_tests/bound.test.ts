// account-transaction's guards on a post and a correction judged by
// core's guard of the power over every circle they change or bind, on a
// database holding the app's core, the account and transaction feats and
// this graft: each binds the account of every line it names, so beside
// record-entry over the entry's circle each needs record-entry over each
// line's account's; `unbound`, what the guard asks of every end past the
// entry's own, refuses each, naming the first account's circle the actor
// lacks it over, and lets each once they hold it. A write naming no line
// binds none, and a line naming an account not there is refused as such.
// The slice's other tests share the database, so this one keeps to
// circles, people and accounts of its own. Run by `cella test slice
// account-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'lined-ana@test.example'
const day = '2027-02-05'

// Why the actor may not bind what a write of `op` binds past its entry,
// its payload naming `accounts` on its lines, as core's guard on the
// power asks it.
const unbound = async (op: string, accounts: string[]) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [
    ana,
    op,
    { entry: 'je-lined', circle: 'lined-desk', lines: accounts.map((account, i) => ({ account, side: i ? 'credit' : 'debit', cents: 100_00 })) },
    day,
  ])).rows[0].why

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('lined-desk', 'Desk'), ('lined-shop', 'Shop')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana')`, [ana])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('lined-desk-keeper', 'lined-desk', 'Desk keeper'), ('lined-shop-keeper', 'lined-shop', 'Shop keeper')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('lined-desk-keeper', circle.assembly(), 'record-entry', 'm-2027-921/1', '2027-01-01', 'lined-desk')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('lined-desk', $1, 'lined-desk-keeper')`, [ana])
  await db.query(
    `INSERT INTO account.account (circle, code, label, kind) VALUES
       ('lined-desk', '60791', 'Desk purchases', 'expense'), ('lined-shop', '40791', 'Shop suppliers', 'liability')`,
  )
})

after(async () => {
  await db.end()
})

test("a post and a correction bind each line's account, so each needs record-entry over its circle", async () => {
  for (const op of ['transaction:transaction:post', 'transaction:transaction:adjust']) {
    assert.equal(await unbound(op, ['60791']), null, "the desk's account, whose circle Ana keeps the books of")
    assert.match((await unbound(op, ['60791', '40791'])) ?? '', new RegExp(`^${op} binds a record of lined-shop: the actor holds record-entry by no mandate covering lined-shop's records`))
  }
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('lined-shop-keeper', circle.assembly(), 'record-entry', 'm-2027-921/2', '2027-01-01', 'lined-shop')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('lined-shop', $1, 'lined-shop-keeper')`, [ana])
  for (const op of ['transaction:transaction:post', 'transaction:transaction:adjust']) {
    assert.equal(await unbound(op, ['60791', '40791']), null)
    assert.equal(await unbound(op, []), null)
    assert.match((await unbound(op, ['60791', '40799'])) ?? '', new RegExp(`^${op} binds a record that is not there`))
  }
})
