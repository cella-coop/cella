// invoice-transaction's posting judged by core's guard of the power over
// every circle it changes or binds, on a database holding the app's
// core, the invoice and transaction feats and this graft: an invoice's issue and its void
// each bind the entry they post, so beside issue-invoice over the
// invoice's circle each needs post-approved over the same circle, the
// invoice's, never the entry's own, the books'; `unbound`, what the guard
// asks of every end past the invoice's own, refuses each, naming the
// invoice's circle, while the actor holds no post-approved there, or holds
// it over another circle alone, and lets each once they hold it there.
// Holding it reads no line of the books. An event of no amount posts no
// entry and binds none, and an entry not there is refused as such. The
// slice's other tests share the database, so this one keeps to circles,
// people, records and entries of its own. Its guards refuse a write naming another
// invoice's entry, in another circle, its own other event's, or none.
// Run by `cella test slice invoice-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'bound-ana@test.example'
const day = '2027-01-05'
let entry = ''
// The entry of its other event, posted by invoice:invoice:void.
let second = ''

// Why the actor may not bind what a write of `op` binds past its invoice,
// its payload naming `posted` as the entry it posts, as core's guard on
// the power asks it.
const unbound = async (op: string, posted: string | null) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [ana, op, { invoice: 'B-2089-0001', entry: posted }, day])).rows[0].why

// The entry a write of `op` posts: its own event's.
const own = (op: string) => (op === 'invoice:invoice:void' ? second : entry)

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
  (await db.query<{ why: string | null }>(`SELECT ${fn}($1::jsonb) AS why`, [{ invoice: record, entry: named }])).rows[0].why

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('bound-desk', 'Desk'), ('bound-other', 'Other'), ('bound-books', 'Books')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana')`, [ana])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('bound-desk-lead', 'bound-desk', 'Desk lead')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('bound-desk-lead', circle.assembly(), 'issue-invoice', 'm-2027-901/1', '2027-01-01', 'bound-desk')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('bound-desk', $1, 'bound-desk-lead')`, [ana])
  // Desk's invoice of one line, its net its line's, made in one
  // transaction since its lines making its net is checked at commit.
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('B-2089', 3)`)
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, label, net, total)
     VALUES ('bound-desk', 'B-2089-0001', 'B-2089', 1, '2027-01-05', '2027-02-05', 'Yard Shop', 'Survey', cella.amount(120_00), cella.amount(120_00))`,
  )
  await db.query(
    `INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ('B-2089-0001', 1, 'Survey', 1, cella.amount(120_00), cella.amount(120_00), 0)`,
  )
  await db.query('COMMIT')
  // The entries its events post, kept by the books' circle, and the
  // postings linking them.
  entry = await booked('Bound B-2089-0001', `INSERT INTO invoice_transaction.posting (entry, invoice, event) VALUES ($1, 'B-2089-0001', 'issue')`)
  second = await booked('Bound B-2089-0001 void', `INSERT INTO invoice_transaction.posting (entry, invoice, event) VALUES ($1, 'B-2089-0001', 'void')`)
})

after(async () => {
  await db.end()
})

test("an invoice's issue and its void bind the entry they post, so each needs post-approved over the invoice's circle, and holding it reads no line", async () => {
  const before = await seen()
  for (const op of ['invoice:invoice:issue', 'invoice:invoice:void']) {
    assert.match((await unbound(op, own(op))) ?? '', new RegExp(`^${op} binds a record of bound-desk: the actor holds no mandate for post-approved over bound-desk's records`))
  }
  // Held over another circle alone, it does not reach the invoice's.
  await grant('bound-other', 8)
  for (const op of ['invoice:invoice:issue', 'invoice:invoice:void']) {
    assert.match((await unbound(op, own(op))) ?? '', new RegExp(`^${op} binds a record of bound-desk: the actor holds post-approved by no mandate covering bound-desk's records`))
  }
  await grant('bound-desk', 9)
  for (const op of ['invoice:invoice:issue', 'invoice:invoice:void']) {
    assert.equal(await unbound(op, own(op)), null)
    assert.equal(await unbound(op, null), null)
    assert.match((await unbound(op, 'je-404')) ?? '', new RegExp(`^${op} binds a record that is not there`))
  }
  assert.equal(await seen(), before)
  assert.equal(before, 0)
})

test("the guards hold the entry a write names to its own invoice's event, so it binds no other record's entry: another circle's, its other event's, or none", async () => {
  // Another circle's invoice, posted for the same event.
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, label, net, total)
     VALUES ('bound-other', 'B-2089-0002', 'B-2089', 2, '2027-01-05', '2027-02-05', 'Yard Shop', 'Survey', cella.amount(120_00), cella.amount(120_00))`,
  )
  await db.query(
    `INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ('B-2089-0002', 1, 'Survey', 1, cella.amount(120_00), cella.amount(120_00), 0)`,
  )
  await db.query('COMMIT')
  const elsewhere = await booked('Bound B-2089-0002', `INSERT INTO invoice_transaction.posting (entry, invoice, event) VALUES ($1, 'B-2089-0002', 'issue')`)
  assert.match((await judged('invoice_transaction.issued', 'B-2089-0001', elsewhere)) ?? '', new RegExp(`^the write names ${elsewhere}, not ${entry}, the entry B-2089-0001's issue posted\\. Name the entry the event posted\\.$`))
  assert.match((await judged('invoice_transaction.voided', 'B-2089-0001', entry)) ?? '', new RegExp(`^the write names ${entry}, not ${second}, the entry B-2089-0001's void posted\\.`))
  assert.match((await judged('invoice_transaction.issued', 'B-2089-0001', null)) ?? '', new RegExp(`^the write names none, not ${entry}, `))
  // Naming its own event's entry, the write is judged on past it.
  assert.doesNotMatch((await judged('invoice_transaction.issued', 'B-2089-0001', entry)) ?? '', /^the write names /)
  assert.doesNotMatch((await judged('invoice_transaction.voided', 'B-2089-0001', second)) ?? '', /^the write names /)
  assert.doesNotMatch((await judged('invoice_transaction.issued', 'B-2089-0002', elsewhere)) ?? '', /^the write names /)
})
