// The timesheets alone, on a database holding only the app's core and
// this feat: an entry makes its member's month in its circle, is corrected
// only by lowering its time, an approved month takes no entry nor
// correction and stays approved, another circle's month stays open, only a
// submitted month is approved, the guards refuse a correction not the
// actor's own, and a log and a submission register whose time they
// concern, for core's guard to judge; and its handlers write what
// evolve leaves, refusing a write over an entry or a month not there,
// over an approved month or that its rules refuse before the append, and
// an append over a month approved since its load. Run by `cella test slice timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Settled } from '../shared/models/evolve.ts'
import type { Approved, Logged, Submitted } from '../shared/models/timesheet.ts'
import { actions } from '../shared/models/commands.ts'
import * as handlers from '../server/handlers/timesheet.ts'
import { postgres } from '../server/drivers/pg/timesheets.ts'
import { months } from '../server/drivers/pg/timesheet.ts'
import type { Open } from '../server/ports/index.ts'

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

// Core's authority, which the reading test stands a stub in for and the
// handlers' tests put back.
let authority: { fn: string; covered: string; owner: string } | undefined

before(async () => {
  await db.connect()
  authority = (await db.query('SELECT fn, covered, owner FROM cella.authority')).rows[0]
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

test('outside a write the guards judge no one\'s entry their own, and leave whose time a log or a submission is to core\'s guard, by what each op registers', async () => {
  assert.equal(await guard('logs', { member: lea, day: '2026-10-12' }), null)
  for (const op of ['timesheet:entry:log', 'timesheet:period:submit']) {
    assert.equal((await db.query<{ w: string | null }>('SELECT circle.whose($1, $2) AS w', [op, { member: lea, month: '2026-11' }])).rows[0].w, lea, op)
  }
  assert.equal((await db.query<{ w: string | null }>('SELECT circle.whose($1, $2) AS w', ['timesheet:entry:correct', { entry: '1' }])).rows[0].w, null)
  assert.match((await guard('corrects', { entry: '1', minutes: 0 })) ?? '', /^the actor may not correct another member's time\. Sign in as the worker who logged it\.$/)
  assert.equal(await guard('corrects', { entry: '0', minutes: 0 }), 'no entry 0. Name an entry the org holds.')
  assert.match((await guard('submits', { member: lea, month: '2026-11' })) ?? '', /^the member's 2026-11 in \S+ was not submitted by this write\. Submit a month that holds time\.$/)
  assert.match((await guard('approves', { member: lea, month: '2026-10' })) ?? '', /was not approved by this write/)
  assert.match((await guard('approves', { member: lea, month: '2025-01' })) ?? '', /^the member has no timesheet for 2025-01 in \S+\. Name a month its member logged time in\.$/)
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

// The handlers, each a write signed by a worker who holds log-time and an
// approver who holds approve-time in the root: a log, a correction, a
// submission and an approval write the entries and months evolve leaves,
// which their entries replay to, row for row; a write over an entry or a
// month not there, or over an approved month, is refused before the
// append, as is one the rules refuse, and an append over a month another
// write approved since its load is refused.
const scope = 'handlers.example'
const worker = 'worker@handlers.example'
const approver = 'approver@handlers.example'
const as = (actor: string): Deps => ({ db: db as unknown as Db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    const then = async <T>(loaded: T) => {
      await after?.(tx)
      return loaded
    }
    return {
      ...port,
      claim: async (input) => then(await port.claim(input)),
      load: async (id) => then(await port.load(id)),
      month: async (period) => then(await port.month(period)),
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

// A command called with one item, answering its write's outcome.
const once =
  <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>) =>
  (input: I, deps: Deps, open: Open) =>
    single(command, open)(input, deps)
const logged = once(handlers.log)
const correct = once(handlers.correct)
const submit = once(handlers.submit)
const approve = once(handlers.approve)

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The log's settled entries, in order, as a fold reads them.
const settled = async (): Promise<Settled[]> =>
  (
    await db.query<Settled>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

// The worker's entries and months as evolve holds them, but an entry's
// minutes and their commitments, read from their rows.
const rows = async () => ({
  entries: (
    await db.query(
      `SELECT circle, id::text AS id, member, to_char(day, 'YYYY-MM-DD') AS day, billable, note FROM timesheet.entry WHERE member = $1 ORDER BY id`,
      [worker],
    )
  ).rows,
  months: (
    await db.query(
      `SELECT circle, member, month, to_char(submitted, 'YYYY-MM-DD') AS submitted, to_char(approved, 'YYYY-MM-DD') AS approved, approver
       FROM timesheet.period WHERE member = $1 ORDER BY month, circle`,
      [worker],
    )
  ).rows,
})

let root = ''

test('the handlers sign in as a worker holding log-time and an approver holding approve-time in the root, which enables timesheet', async () => {
  await db.query('UPDATE cella.authority SET fn = $1, covered = $2, owner = $3', [authority!.fn, authority!.covered, authority!.owner])
  await db.query(`SET cella.clock = '2026-11-03'`)
  await db.query(`SET cella.scope = '${scope}'`)
  root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  for (const [who, power] of [[worker, 'log-time'], [approver, 'approve-time']] as const) {
    await db.query(`INSERT INTO person.person (address, name) VALUES ($1, $1)`, [who])
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ($1, $2, $1)`, [`handlers-${power}`, root])
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ($1, $2, $3, $4, '2025-01-01')`, [`handlers-${power}`, root, power, `m-test/${power}`])
    await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, $3)`, [root, who, `handlers-${power}`])
  }
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'timesheet')`, [root])
})

test('each handler writes the entries and months evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const first = settledOf<Logged>(await logged({ member: worker, day: '2026-10-29', minutes: 240, billable: true, note: 'Proofs' }, as(worker), open))
  assert.deepEqual({ ...first, entry: '' }, { entry: '', circle: root, member: worker, day: '2026-10-29', minutes: 240, billable: true })
  const second = settledOf<Logged>(await logged({ member: worker, day: '2026-10-30', minutes: 180, billable: false }, as(worker), open))
  settledOf(await correct({ entry: second.entry, minutes: 120 }, as(worker), open))
  settledOf(await correct({ entry: second.entry, minutes: 150 }, as(worker), open))
  const period = { member: worker, month: '2026-10', circle: root }
  assert.equal(settledOf<Submitted>(await submit(period, as(worker), open)).submitted, '2026-11-03')
  assert.equal(settledOf<Approved>(await approve(period, as(approver), open)).approved, '2026-11-03')
  const minutes = await db.query(`SELECT minutes FROM timesheet.entry WHERE member = $1 ORDER BY id`, [worker])
  assert.deepEqual(minutes.rows.map((r) => r.minutes), [240, 120], 'a correction lowers alone, and the minutes go to the append as given')
  const evolved = replay(await settled())
  assert.deepEqual(
    {
      entries: [...evolved.entries.values()].map(({ minutes: _, committed: __, ...t }) => t),
      months: [...evolved.months.values()],
    },
    await rows(),
  )
  assert.equal(evolved.entries.get(second.entry)?.committed.length, 3, 'its log and both corrections commit to its minutes')
})

test('a write over an entry or a month not there, over an approved month, or that the rules refuse, is refused before the append', async () => {
  const { open, seen } = counted()
  const [entry] = (await db.query<{ id: string }>(`SELECT id::text AS id FROM timesheet.entry WHERE member = $1 ORDER BY id LIMIT 1`, [worker])).rows
  const october = { member: worker, month: '2026-10', circle: root }
  assert.equal(reason(await logged({ member: worker, day: '2026-10-31', minutes: 60, billable: true }, as(worker), open)), `the member's 2026-10 in ${root} was approved on 2026-11-03: it takes no new entries`)
  assert.equal(reason(await correct({ entry: entry.id, minutes: 0 }, as(worker), open)), `the member's 2026-10 in ${root} was approved on 2026-11-03: its entries stand`)
  assert.equal(reason(await correct({ entry: '999999', minutes: 0 }, as(worker), open)), 'no entry 999999. Name an entry the org holds.')
  assert.equal(reason(await submit(october, as(worker), open)), `the member's 2026-10 in ${root} was approved on 2026-11-03`)
  assert.equal(reason(await approve(october, as(approver), open)), `the member's 2026-10 in ${root} was approved on 2026-11-03`)
  assert.equal(reason(await approve({ ...october, month: '2026-09' }, as(approver), open)), `the member has no timesheet for 2026-09 in ${root}. Name a month its member logged time in.`)
  assert.equal(reason(await submit({ ...october, month: '2026-09' }, as(worker), open)), `the member's 2026-09 in ${root} has no time in it. Log time in it first.`)
  assert.equal(reason(await logged({ member: worker, day: '2026-11-04', minutes: 60, billable: true }, as(worker), open)), 'an entry for 2026-11-04 is in the future. Log it 2026-11-03 or earlier.')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  settledOf(await logged({ member: worker, day: '2026-11-02', minutes: 60, billable: true }, as(worker), open))
  const november = { ...october, month: '2026-11' }
  assert.equal(reason(await approve(november, as(approver), open)), `the member's 2026-11 in ${root} is not submitted`)
  settledOf(await submit(november, as(worker), open))
  assert.equal(reason(await approve(november, as(approver), open)), '2026-11 is not over. Approve it from 2026-12-01.')
  assert.equal(seen.appends, 2, 'only the log and the submission reached the append')
})

// Whose time a log or a submission is each op registers, and core's
// guard on log-time judges it as the notary settles the write: held by a
// mandate scoped to its holder, granted to every person, log-time covers
// the actor's own time alone, so the approver logs and submits none of
// the worker's.
test('a log or a submission of another member\'s time is refused by core\'s guard where the actor holds log-time by a holder-scoped mandate', async () => {
  const { open } = counted()
  const november = { member: worker, month: '2026-11', circle: root }
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES ('person', $1, 'log-time', 'm-test/log-time-holder', 'holder', '2025-01-01')`, [root])
  try {
    const id = (await db.query<{ id: string }>(`SELECT id::text FROM circle.mandate WHERE policy = 'm-test/log-time-holder'`)).rows[0].id
    const words = `the actor holds log-time by no mandate covering ${root}'s records: mandate ${id} grants it to every person over its holder's own records alone, and the write concerns another person's; a tenure of a role holding it there, handlers-log-time in ${root} (mandate 1, issued by ${root}), or a motion of ${root} granting it over ${root}'s records would allow it`
    assert.equal(reason(await logged({ member: worker, day: '2026-11-02', minutes: 60, billable: true }, as(approver), open)), words)
    assert.equal(reason(await submit(november, as(approver), open)), words)
  } finally {
    await db.query(`DELETE FROM circle.mandate WHERE policy = 'm-test/log-time-holder'`)
  }
})

test('an append over a month another write approved since its load is refused', async () => {
  const [entry] = (await db.query<{ id: string }>(`SELECT id::text AS id FROM timesheet.entry WHERE member = $1 AND day = '2026-11-02'`, [worker])).rows
  const { open } = counted((tx) =>
    tx.query(`UPDATE timesheet.period SET approved = '2026-11-03', approver = $2 WHERE member = $1 AND month = '2026-11'`, [worker, approver]),
  )
  assert.equal(reason(await correct({ entry: entry.id, minutes: 30 }, as(worker), open)), `entry ${entry.id} moved on since it was read`)
  const { rows: left } = await db.query(`SELECT e.minutes, p.approved FROM timesheet.entry e, timesheet.period p WHERE e.id = $1 AND p.member = e.member AND p.month = '2026-11'`, [entry.id])
  assert.deepEqual(
    left.map((r) => ({ ...r, approved: r.approved !== null })),
    [{ minutes: 60, approved: true }],
    'the other write stands, and the refused correction changed nothing',
  )
  // The month put back as the tests after this one take it, open, past
  // the trigger that keeps an approval.
  await db.query('SET session_replication_role = replica')
  await db.query(`UPDATE timesheet.period SET approved = NULL, approver = NULL WHERE member = $1 AND month = '2026-11'`, [worker])
  await db.query('RESET session_replication_role')
})

// A call of several items is one entry, signed once (architecture/record-changes.md,
// "Plural calls"): each log, correction and submission stands alone, so
// each item that stands applies and each refused one is named by its
// place; a call of approvals is approved whole unless its caller asks
// each month alone.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)

test('a call of a week\'s entries is one entry, applying each day that stands and naming each refused one by its place', async () => {
  const before = await entries()
  const days = ['2026-11-02', '2026-11-04', '2026-11-03']
  const out = await handlers.log(days.map((day) => ({ member: worker, day, minutes: 30, billable: false })), as(worker), postgres)
  assert.deepEqual(out.applied.map((l) => l.day), ['2026-11-02', '2026-11-03'])
  assert.deepEqual(out.refused, [{ item: 1, reason: 'an entry for 2026-11-04 is in the future', fix: 'Log it 2026-11-03 or earlier.' }])
  assert.equal(await entries(), before + 1, 'the call is one entry')
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 3, 'the entry holds every item in its place')
  const logged = await db.query(`SELECT to_char(day, 'YYYY-MM-DD') AS day, minutes FROM timesheet.entry WHERE id = ANY($1::bigint[]) ORDER BY id`, [out.applied.map((l) => l.entry)])
  assert.deepEqual(logged.rows, [{ day: '2026-11-02', minutes: 30 }, { day: '2026-11-03', minutes: 30 }])
  const evolved = replay(await settled())
  assert.deepEqual(out.applied.map((l) => evolved.entries.get(l.entry)?.day), ['2026-11-02', '2026-11-03'], 'both replay from the call\'s entry')
})

test('a call where nothing applied is no entry', async () => {
  const before = await entries()
  const out = await handlers.correct([{ entry: '999998', minutes: 0 }, { entry: '999999', minutes: 0 }], as(worker), postgres)
  assert.deepEqual(out, {
    applied: [],
    refused: [
      { item: 0, reason: 'no entry 999998', fix: 'Name an entry the org holds.' },
      { item: 1, reason: 'no entry 999999', fix: 'Name an entry the org holds.' },
    ],
    entry: null,
  })
  assert.equal(await entries(), before)
})

test('a call of approvals is approved whole, unless its caller asks each month alone', async () => {
  await db.query(`SET cella.clock = '2026-12-01'`)
  const months = [{ member: worker, month: '2026-11', circle: root }, { member: worker, month: '2026-09', circle: root }]
  const approvedOn = async () => (await db.query(`SELECT to_char(approved, 'YYYY-MM-DD') AS approved FROM timesheet.period WHERE member = $1 AND month = '2026-11'`, [worker])).rows[0].approved
  const before = await entries()
  const whole = await handlers.approve(months, as(approver), postgres)
  assert.deepEqual(whole, {
    applied: [],
    refused: [
      { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' },
      { item: 1, reason: `the member has no timesheet for 2026-09 in ${root}`, fix: 'Name a month its member logged time in.' },
    ],
    entry: null,
  })
  assert.equal(await entries(), before, 'an atomic call one item refused is no entry')
  assert.equal(await approvedOn(), null, 'the month it approved rolled back with the call')
  const alone = await handlers.approve(months, as(approver), postgres, { atomic: false })
  assert.deepEqual(alone.applied.map((a) => [a.month, a.approved]), [['2026-11', '2026-12-01']])
  assert.deepEqual(alone.refused, [{ item: 1, reason: `the member has no timesheet for 2026-09 in ${root}`, fix: 'Name a month its member logged time in.' }])
  assert.equal(await approvedOn(), '2026-12-01')
})

test('each command declares whether a call is atomic, and only an approval leaves it to its caller', () => {
  for (const op of ['timesheet:entry:log', 'timesheet:entry:correct', 'timesheet:period:submit'] as const) {
    assert.equal(atomic(actions[op]), false, `${op} stands item by item`)
  }
  assert.equal(atomic(actions['timesheet:body:save']), true)
  assert.equal(atomic(actions['timesheet:period:approve']), true, 'an approval is whole unless its caller asks')
  assert.equal(atomic(actions['timesheet:period:approve'], false), false)
  assert.throws(() => atomic(actions['timesheet:entry:log'], true), /declares atomic false, not its caller's choice/)
})
