// A run's generation judged by core's guard of the power over every
// circle it changes or binds, on a database holding the app's core, the
// payslip and timesheet feats and this graft: a run binds the months it
// reads, each circle its payload's `months` names, so beside
// prepare-payroll over the run's own circle it needs approve-time,
// timesheet's power over a circle's time, over each of those; `unbound`,
// what the guard asks of every end past the record's own, refuses it,
// naming the first circle the generator holds no approve-time over, in
// the list's order, and lets it once they do. A circle keeping no time that month is refused as a record not
// there, and a run naming none binds none. Run by `cella test slice
// payslip-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'bound-ana@test.example'
const sam = 'bound-sam@test.example'
const day = '2041-04-02'
const op = 'payslip:run:generate'

// Why the generator may not bind what a run of March binds past its
// record, its payload naming `months`, as core's guard on the power asks
// it.
const unbound = async (months: string[] | null) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [ana, op, { month: '2041-03', months }, day])).rows[0].why

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('bound-web', 'Web'), ('bound-brand', 'Brand')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana'), ($2, 'Sam')`, [ana, sam])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('bound-web-time', 'bound-web', 'Web time'), ('bound-brand-time', 'bound-brand', 'Brand time')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('bound-web-time', circle.assembly(), 'approve-time', 'm-2041-911/1', '2041-01-01', 'bound-web')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('bound-web', $1, 'bound-web-time')`, [ana])
  // Sam's March is kept in Web and in Brand, both approved.
  await db.query(
    `INSERT INTO timesheet.period (circle, member, month, submitted, approved, approver) VALUES
       ('bound-web', $1, '2041-03', '2041-03-31', '2041-04-01', $2), ('bound-brand', $1, '2041-03', '2041-03-31', '2041-04-01', $2)`,
    [sam, ana],
  )
})

after(async () => {
  await db.end()
})

test('the run registers the months it reads by approve-time, its one end', async () => {
  const { rows } = await db.query(`SELECT member, fn::text AS fn, power FROM circle_person.binding WHERE op = $1`, [op])
  assert.deepEqual(rows, [{ member: 'months', fn: 'payslip_timesheet.kept(text)', power: 'approve-time' }])
})

test("a run reading months of Web and Brand needs approve-time over both, refused at Brand's until they hold it there", async () => {
  assert.equal(await unbound(['2041-03~bound-web']), null)
  assert.match((await unbound(['2041-03~bound-web', '2041-03~bound-brand'])) ?? '', new RegExp(`^${op} binds a record of bound-brand: the actor holds approve-time by no mandate covering bound-brand's records`))
  assert.match((await unbound(['2041-03~bound-brand', '2041-03~bound-web'])) ?? '', new RegExp(`^${op} binds a record of bound-brand: `))
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('bound-brand-time', circle.assembly(), 'approve-time', 'm-2041-911/2', '2041-01-01', 'bound-brand')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('bound-brand', $1, 'bound-brand-time')`, [ana])
  assert.equal(await unbound(['2041-03~bound-web', '2041-03~bound-brand']), null)
})

test('a circle keeping no time that month is refused as a record not there, and a run naming none binds none', async () => {
  assert.match((await unbound(['2041-02~bound-web'])) ?? '', new RegExp(`^${op} binds a record that is not there`))
  assert.equal(await unbound([]), null)
  assert.equal(await unbound(null), null)
})
