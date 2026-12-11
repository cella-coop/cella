// The timesheets alone, on a database holding only the app's core and
// this feat: an entry makes its member's month in its circle, is corrected
// only by lowering its time, an approved month takes no entry nor
// correction and stays approved, another circle's month stays open, only a
// submitted month is approved, and the guards refuse what is not the
// actor's own. Run by `cella test slice timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db } from '@cella/org-db'
import { months } from '../server/drivers/pg/timesheet.ts'

const db = new pg.Client()
const lea = 'lea@lanterne.example'

// Who reads, on the app's role as the server connects: the rows a query
// returns read as `actor`, or as no one. A stub authority stands in for
// core's, which says who holds a power by seats this test does not make.
const app = new pg.Client({ user: 'cella_app' })
const reading = async (actor: string | null, sql: string, values: unknown[] = []) => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor ?? ''])
  return (await app.query(sql, values)).rows
}

const log = (day: string, hours: number, billable = true) =>
  db.query('INSERT INTO timesheet.entry (member, day, minutes, billable) VALUES ($1, $2, $3, $4)', [lea, day, Math.round(hours * 60), billable])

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
  (await db.query<{ r: string | null }>(`SELECT timesheet.${fn}($1) AS r`, [payload])).rows[0].r

before(async () => {
  await db.connect()
})

after(async () => {
  await app.end()
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'membership_timesheet', 'project_timesheet')`)
  assert.deepEqual(rows, [])
})

test('an entry makes its member\'s month, open, and the sheet adds its hours up', async () => {
  await log('2026-10-12', 3)
  await log('2026-10-12', 4, false)
  await log('2026-10-13', 7)
  const { rows } = await db.query(
    `SELECT month, hours::float8 AS hours, billable::float8 AS billable, entries, state FROM timesheet.sheet WHERE member = $1`,
    [lea],
  )
  assert.deepEqual(rows, [{ month: '2026-10', hours: 14, billable: 10, entries: 3, state: 'open' }])
})

test('an entry is more than no time and at most a day', async () => {
  for (const [hours, says] of [[0, /an entry of no time is not logged/], [24.5, /entry_minutes_check/]] as const) {
    await db.query('BEGIN')
    await assert.rejects(log('2026-10-14', hours), says)
    await db.query('ROLLBACK')
  }
})

test('an entry is corrected by lowering its time, to none, and the sheet reads what it says now', async () => {
  const seven = `SELECT id FROM timesheet.entry WHERE member = '${lea}' AND day = '2026-10-13'`
  await db.query(`UPDATE timesheet.entry SET minutes = 120 WHERE id = (${seven})`)
  const sheet = async () =>
    (await db.query(`SELECT hours::float8 AS hours, billable::float8 AS billable, entries FROM timesheet.sheet WHERE member = $1`, [lea])).rows[0]
  assert.deepEqual(await sheet(), { hours: 9, billable: 5, entries: 3 })
  await refused(() => db.query(`UPDATE timesheet.entry SET minutes = 180 WHERE id = (${seven})`), /is corrected only by lowering its time/)
  await refused(() => db.query(`UPDATE timesheet.entry SET day = '2026-10-14' WHERE id = (${seven})`), /is corrected only by lowering its time/)
  await refused(() => db.query(`UPDATE timesheet.entry SET billable = false WHERE id = (${seven})`), /is corrected only by lowering its time/)
  await db.query(`UPDATE timesheet.entry SET minutes = 0 WHERE id = (${seven})`)
  assert.deepEqual(await sheet(), { hours: 7, billable: 3, entries: 2 })
})

test('only a submitted month is approved', async () => {
  await refused(
    () => db.query(`UPDATE timesheet.period SET approved = '2026-11-02', approver = 'yusuf@lanterne.example' WHERE member = $1`, [lea]),
    /the member's 2026-10 in \S+ is not submitted/,
  )
})

test('an approved month takes no new entry, and stays approved', async () => {
  await db.query(`UPDATE timesheet.period SET submitted = '2026-10-30' WHERE member = $1 AND month = '2026-10'`, [lea])
  await db.query(
    `UPDATE timesheet.period SET approved = '2026-11-02', approver = 'yusuf@lanterne.example' WHERE member = $1 AND month = '2026-10'`,
    [lea],
  )
  await refused(() => log('2026-10-30', 2), /the member's 2026-10 in \S+ was approved on 2026-11-02: it takes no new entries/)
  await refused(
    () => db.query(`UPDATE timesheet.period SET submitted = '2026-11-03' WHERE member = $1 AND month = '2026-10'`, [lea]),
    /was approved on 2026-11-02/,
  )
  await refused(
    () => db.query(`UPDATE timesheet.entry SET minutes = 60 WHERE member = $1 AND day = '2026-10-12'`, [lea]),
    /the member's 2026-10 in \S+ was approved on 2026-11-02: its entries stand/,
  )
  await log('2026-11-02', 7)
})

test('time for another circle is a month of its own: open while the root\'s is approved, and an entry keeps its circle', async () => {
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(`INSERT INTO timesheet.entry (member, day, minutes, circle) VALUES ($1, '2026-10-30', 120, 'web')`, [lea])
  const { rows } = await db.query(
    `SELECT circle = 'web' AS web, hours::float8 AS hours, entries, state FROM timesheet.sheet WHERE member = $1 AND month = '2026-10' ORDER BY circle = 'web'`,
    [lea],
  )
  assert.deepEqual(rows, [
    { web: false, hours: 7, entries: 2, state: 'approved' },
    { web: true, hours: 2, entries: 1, state: 'open' },
  ])
  await refused(
    () => db.query(`UPDATE timesheet.entry SET circle = circle.assembly() WHERE member = $1 AND circle = 'web'`, [lea]),
    /is corrected only by lowering its time/,
  )
})

test('a person\'s months on core\'s people: a row for each circle\'s, keyed by its month and circle, with its approver by name', async () => {
  await db.query(`INSERT INTO person.person (address, name) VALUES ('yusuf@lanterne.example', 'Yusuf Benali') ON CONFLICT DO NOTHING`)
  const read = await months(db as unknown as Db, lea, lea)
  assert.deepEqual(
    read.months.map((m) => [m.id.replace(/\/(?!web$).*$/, '/root'), m.state, m.approver_name]),
    [
      ['2026-11/root', 'open', null],
      ['2026-10/root', 'approved', 'Yusuf Benali'],
      ['2026-10/web', 'open', null],
    ],
  )
  assert.deepEqual([read.own, read.acting], [true, true])
  const theirs = await months(db as unknown as Db, lea, 'yusuf@lanterne.example')
  assert.deepEqual([theirs.own, theirs.acting], [false, true])
})

test('outside a write the guards judge no one\'s time their own', async () => {
  assert.match((await guard('logs', { member: lea, day: '2026-10-12' })) ?? '', /^the actor may not log time for another member: only their own$/)
  assert.match((await guard('corrects', { entry: '1', minutes: 0 })) ?? '', /^the actor may not correct another member's time: only their own$/)
  assert.equal(await guard('corrects', { entry: '0', minutes: 0 }), 'no entry 0')
  assert.match((await guard('submits', { member: lea, month: '2026-11' })) ?? '', /^the actor may not submit another member's time: only their own$/)
  assert.match((await guard('approves', { member: lea, month: '2026-10' })) ?? '', /was not approved by this write/)
  assert.match((await guard('approves', { member: lea, month: '2025-01' })) ?? '', /^the member has no timesheet for 2025-01 in \S+$/)
})

test('as the app role, a member reads their own entries, months and sheets; whoever approves time, everyone\'s; no one signed in, none', async () => {
  await app.connect()
  await db.query(`CREATE SCHEMA mandate`)
  await db.query(
    `CREATE FUNCTION mandate.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean
     LANGUAGE sql STABLE RETURN actor = 'hugo@lanterne.example' AND power = 'approve-time'`,
  )
  await db.query(`GRANT USAGE ON SCHEMA mandate TO cella_app`)
  await db.query(
    `CREATE FUNCTION mandate.covered(actor text, power text, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN CASE WHEN mandate.may(actor, power, NULL, NULL, day) THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
  )
  await db.query(`INSERT INTO cella.authority (fn, covered, owner) VALUES ('mandate.may(text, text, bigint, text, date)', 'mandate.covered(text, text, date)', 'test') ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`)
  const camille = 'camille@lanterne.example'
  await db.query(`INSERT INTO timesheet.entry (member, day, minutes, billable) VALUES ($1, '2026-10-05', 420, true)`, [camille])
  const members = async (actor: string | null, sql: string) => [...new Set((await reading(actor, sql)).map((r) => r.member))]
  for (const sql of ['SELECT member FROM timesheet.entry', 'SELECT member FROM timesheet.period', 'SELECT member FROM timesheet.sheet']) {
    assert.deepEqual(await members(lea, sql), [lea], sql)
    assert.deepEqual(await members(camille, sql), [camille], sql)
    assert.deepEqual((await members('hugo@lanterne.example', sql)).sort(), [camille, lea], sql)
    assert.deepEqual(await members(null, sql), [], sql)
  }
})
