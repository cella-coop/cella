// A run from approved time, on a database holding the app's core, the
// payslip and timesheet feats and this graft: `payslip_timesheet.timed`
// holds a run back while a member's month is open or only submitted in
// any circle they worked for, and takes it once every month is approved
// and each payslip holds the minutes of all of them and its payload
// names every circle they are kept in. Run by `cella test slice
// payslip-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { postgres as hours } from '../server/drivers/pg/hours.ts'

const db = new pg.Client()
const lea = 'lea@lanterne.example'
const thomas = 'thomas@lanterne.example'

// The guard's verdict on October's run, its payload naming `months`, the
// circles whose months it reads, each `<month>~<circle>`.
const timed = async (months: string[] = []) => (await db.query<{ r: string | null }>('SELECT payslip_timesheet.timed($1) AS r', [{ month: '2026-10', months }])).rows[0].r
let root = ''

before(async () => {
  await db.connect()
  root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(`INSERT INTO payslip.terms (employee, employer, ratio) VALUES (22, 40, 1.6)`)
  await db.query(
    `INSERT INTO payslip.salary (member, "from", gross) VALUES ($1, '2025-01-01', cella.amount(250000)), ($2, '2025-01-01', cella.amount(250000))`,
    [lea, thomas],
  )
  // Léa works for the root circle and for Web in October: a month in each.
  await db.query(
    `INSERT INTO timesheet.entry (member, day, minutes) VALUES ($1, '2026-10-01', 420), ($1, '2026-10-02', 405), ($2, '2026-10-01', 420)`,
    [lea, thomas],
  )
  await db.query(`INSERT INTO timesheet.entry (member, day, minutes, circle) VALUES ($1, '2026-10-05', 60, 'web')`, [lea])
  await db.query(`INSERT INTO payslip.run (month, generated) VALUES ('2026-10', '2026-11-02')`)
  await db.query(
    `INSERT INTO payslip.payslip (month, member, gross, employee, employer, net)
     SELECT '2026-10', member, cella.amount(gross), cella.amount(employee), cella.amount(employer), cella.amount(net) FROM payslip.due('2026-10')`,
  )
})

after(async () => {
  await db.end()
})

test('only the app\'s core, the feats it joins and this graft are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'transaction', 'membership_timesheet')`)
  assert.deepEqual(rows, [])
})

test('a run waits for every member\'s month to be approved, in every circle they worked for', async () => {
  const first = [root, 'web'].sort()[0]
  assert.equal(await timed(), `a member's 2026-10 in ${first} is open, not approved: the run waits for it. Approve the month's timesheets first.`)
  await db.query(`UPDATE timesheet.period SET submitted = '2026-10-31' WHERE month = '2026-10'`)
  await db.query(`UPDATE timesheet.period SET approved = '2026-11-02', approver = $2 WHERE member = $1 AND circle = $3`, [lea, thomas, root])
  assert.equal(await timed(), `a member's 2026-10 in web is submitted, not approved: the run waits for it. Approve the month's timesheets first.`)
  await db.query(`UPDATE timesheet.period SET approved = '2026-11-02', approver = $2 WHERE member = $1 AND circle = 'web'`, [lea, thomas])
  assert.equal(await timed(), `a member's 2026-10 in ${root} is submitted, not approved: the run waits for it. Approve the month's timesheets first.`)
  await db.query(`UPDATE timesheet.period SET approved = '2026-11-02', approver = $2 WHERE member = $1`, [thomas, lea])
})

test('once approved, each payslip holds its member\'s minutes, summed over their circles, and a run names every circle they are kept in', async () => {
  assert.equal(await timed(), `a member's payslip for 2026-10 does not hold the minutes of their approved months. Prepare the run again from its timesheets.`)
  await db.query(`UPDATE payslip.payslip SET minutes = payslip_timesheet.minutes(member, month) WHERE month = '2026-10'`)
  const [first, second] = [root, 'web'].sort()
  assert.equal(await timed(), `the run reads the months kept in ${first} and names none there: a run names every circle whose time it reads. Prepare the run again from its timesheets.`)
  assert.equal(await timed([`2026-10~${first}`]), `the run reads the months kept in ${second} and names none there: a run names every circle whose time it reads. Prepare the run again from its timesheets.`)
  assert.equal(await timed([`2026-10~${root}`, '2026-10~web']), null)
  const { rows } = await db.query(`SELECT member, minutes FROM payslip.payslip ORDER BY member`)
  assert.deepEqual(rows, [{ member: lea, minutes: 885 }, { member: thomas, minutes: 420 }])
})

test('the minutes a run reads read as their reader: one who reads no payslip reads none', async () => {
  await db.query(`SELECT set_config('cella.actor', $1, false)`, [lea])
  const loaded = await hours(db).load('2026-10')
  assert.deepEqual(loaded.worked, [{ member: lea, minutes: 885 }, { member: thomas, minutes: 420 }])
  assert.deepEqual(loaded.months, [`2026-10~${root}`, '2026-10~web'].sort())
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@lanterne.example', true)`)
    assert.deepEqual((await hours(db).load('2026-10')).worked, [])
  } finally {
    await db.query('ROLLBACK')
  }
})
