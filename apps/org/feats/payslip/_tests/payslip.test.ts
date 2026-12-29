// The payslips alone, on a database holding only the app's core and this
// feat: what each salaried member is due, from the salary in force and
// the terms' rates, and nothing once it has ended; a run prepared with exactly that; a run approved and
// paid once, its payslips fixed from its approval; and the pay ratio; and
// its handlers write what evolve leaves, refusing a write over a run
// prepared, approved or paid already, or not there, or that its rules
// refuse, before the append, and an append over a run approved since its
// load. Run by `cella test slice payslip`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { holding, lending, lent, single, write, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Entry } from '../shared/models/evolve.ts'
import type { Ran } from '../shared/models/payslip.ts'
import { approve, approving, generate, pay } from '../server/handlers/run.ts'
import { saveBody } from '../server/handlers/body.ts'
import { postgres } from '../server/drivers/pg/payslips.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()

// Who reads, on the app's role as the server connects: the rows a query
// returns read as `actor`, or as no one. A stub authority stands in for
// core's, which says who holds a power by seats this test does not make.
const app = new pg.Client({ user: 'cella_app' })
const reading = async (actor: string | null, sql: string, values: unknown[] = []) => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor ?? ''])
  return (await app.query(sql, values)).rows
}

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
  (await db.query<{ r: string | null }>(`SELECT payslip.${fn}($1) AS r`, [payload])).rows[0].r

// Core's authority, which the reading test stands a stub in for and the
// handlers' tests put back.
let authority: { fn: string; covered: string; owner: string } | undefined

before(async () => {
  await db.connect()
  authority = (await db.query('SELECT fn, covered, owner FROM cella.authority')).rows[0]
  await db.query(`SET cella.clock = '2026-11-02'`)
  await db.query(`INSERT INTO payslip.terms (employee, employer, ratio) VALUES (22, 40, 1.6)`)
  await db.query(
    `INSERT INTO payslip.salary (member, "from", gross) VALUES
       ('camille@lanterne.example', '2025-01-01', cella.amount(300000)),
       ('chloe@lanterne.example', '2025-01-01', cella.amount(240000)),
       ('chloe@lanterne.example', '2026-11-01', cella.amount(250000))`,
  )
})

after(async () => {
  await app.end()
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'timesheet', 'transaction')`)
  assert.deepEqual(rows, [])
})

test('each salaried member is due the salary in force on the month\'s first day, less 22 %, with 40 % on top', async () => {
  const { rows } = await db.query(`SELECT member, gross, employee, employer, net FROM payslip.due('2026-10') ORDER BY member`)
  assert.deepEqual(rows, [
    { member: 'camille@lanterne.example', gross: '300000', employee: '66000', employer: '120000', net: '234000' },
    { member: 'chloe@lanterne.example', gross: '240000', employee: '52800', employer: '96000', net: '187200' },
  ])
  const november = await db.query(`SELECT gross FROM payslip.due('2026-11') WHERE member = 'chloe@lanterne.example'`)
  assert.equal(november.rows[0].gross, '250000')
})

test('a salary is due until its last day, and nothing in a month after it ended', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO payslip.salary (member, "from", until, gross) VALUES ('lea@lanterne.example', '2025-01-01', '2026-09-30', cella.amount(200000))`)
    const due = async (month: string) =>
      (await db.query(`SELECT gross FROM payslip.due($1) WHERE member = 'lea@lanterne.example'`, [month])).rows
    assert.deepEqual(await due('2026-09'), [{ gross: '200000' }])
    assert.deepEqual(await due('2026-10'), [])
  } finally {
    await db.query('ROLLBACK')
  }
  await db.query('BEGIN')
  await assert.rejects(
    db.query(`INSERT INTO payslip.salary (member, "from", until, gross) VALUES ('lea@lanterne.example', '2025-01-01', '2024-12-31', cella.amount(200000))`),
    /salary_check/,
  )
  await db.query('ROLLBACK')
})

test('a run is prepared with exactly what its members are due', async () => {
  await db.query(`INSERT INTO payslip.run (month, generated) VALUES ('2026-10', '2026-11-02')`)
  assert.equal(await guard('generates', { month: '2026-10' }), '2026-10\'s payslips are not what its salaried members are due. Prepare the run again from its salaries.')
  await db.query(
    `INSERT INTO payslip.payslip (month, member, gross, employee, employer, net)
     SELECT '2026-10', member, cella.amount(gross), cella.amount(employee), cella.amount(employer), cella.amount(net) FROM payslip.due('2026-10')`,
  )
  assert.equal(await guard('generates', { month: '2026-10' }), null)
  assert.equal(await guard('generates', { month: '2026-09' }), '2026-09\'s run was not prepared by this write. Prepare the run of a month with salaried members.')
})

test('a payslip\'s net is its gross less the employee\'s contributions', async () => {
  await db.query('BEGIN')
  await assert.rejects(
    db.query(`INSERT INTO payslip.payslip (month, member, gross, employee, employer, net) VALUES ('2026-10', 'x', cella.amount(100), cella.amount(10), cella.amount(40), cella.amount(80))`),
    /payslip_check/,
  )
  await db.query('ROLLBACK')
})

test('a run is approved once, even again on its day, and paid only once approved; once approved its payslips never change, and once paid, nothing does', async () => {
  await refused(() => db.query(`UPDATE payslip.run SET paid = '2026-11-02' WHERE month = '2026-10'`), /the 2026-10 run is not approved|run_check/)
  await db.query(`UPDATE payslip.run SET approved = '2026-11-02', approver = 'camille@lanterne.example' WHERE month = '2026-10'`)
  await refused(() => db.query(`UPDATE payslip.payslip SET minutes = 1 WHERE month = '2026-10'`), /the 2026-10 run is approved: its payslips never change/)
  await refused(
    () => db.query(`UPDATE payslip.run SET approved = '2026-11-03', approver = 'julien@lanterne.example' WHERE month = '2026-10'`),
    /the 2026-10 run was approved on 2026-11-02/,
  )
  await refused(
    () => db.query(`UPDATE payslip.run SET approved = '2026-11-02', approver = 'camille@lanterne.example' WHERE month = '2026-10'`),
    /2026-10/,
  )
  await db.query(`UPDATE payslip.run SET paid = '2026-11-02' WHERE month = '2026-10'`)
  await refused(() => db.query(`UPDATE payslip.run SET paid = '2026-11-03' WHERE month = '2026-10'`), /the 2026-10 run was paid on 2026-11-02/)
  assert.equal(await guard('pays', { month: '2026-10' }), null)
})

test('the highest salary is at most the ratio times the lowest', async () => {
  await db.query(`INSERT INTO payslip.salary (member, "from", gross) VALUES ('amina@lanterne.example', '2026-12-01', cella.amount(150000))`)
  await db.query(`INSERT INTO payslip.run (month, generated) VALUES ('2026-12', '2026-11-02')`)
  await db.query(
    `INSERT INTO payslip.payslip (month, member, gross, employee, employer, net)
     SELECT '2026-12', member, cella.amount(gross), cella.amount(employee), cella.amount(employer), cella.amount(net) FROM payslip.due('2026-12')`,
  )
  const spread = async (month: string) => (await db.query<{ r: boolean }>('SELECT payslip.spread($1) AS r', [month])).rows[0].r
  assert.equal(await spread('2026-12'), true)
  assert.equal(await spread('2026-10'), false)
  // Outside a write there is no actor, so no approval is this write's.
  assert.equal(await guard('approves', { month: '2026-10' }), '2026-10\'s run was not approved by this write. Approve a prepared run.')
})

test('a run is in its salaries\' one currency, and one whose salaries name several is refused, never summed nor labelled with one of them', async () => {
  const currency = async (month: string) => (await db.query<{ c: string }>('SELECT payslip.currency($1) AS c', [month])).rows[0].c
  assert.equal(await currency('2026-10'), 'EUR')
  assert.equal(await currency('2027-01'), 'EUR')
  await refused(async () => {
    await db.query(`INSERT INTO payslip.salary (member, "from", currency, gross) VALUES ('ana@lanterne.example', '2027-01-01', 'ISK', cella.amount(45000000))`)
    await currency('2027-01')
  }, /^2027-01's salaries are in EUR and ISK: a run sums its pay in one currency, and foreign exchange is not yet supported: pay every salary of the month in one currency$/)
})

test('the notary\'s guard on a run refuses payslips in several currencies, and payslips in another currency than their salaries\', whatever wrote them', async () => {
  const registered = await db.query(`SELECT fn::text AS fn FROM cella.guard WHERE op = 'payslip:run:generate' AND owner = 'payslip'`)
  assert.deepEqual(registered.rows, [{ fn: 'payslip.generates(jsonb)' }])
  // Rows written past the handler, as a write of the app role could:
  // the run, and each due payslip in its salary's currency.
  const slips = `INSERT INTO payslip.payslip (month, member, currency, gross, employee, employer, net)
    SELECT '2027-02', member, currency, cella.amount(gross), cella.amount(employee), cella.amount(employer), cella.amount(net) FROM payslip.due('2027-02')`
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO payslip.salary (member, "from", currency, gross) VALUES ('ana@lanterne.example', '2027-02-01', 'ISK', cella.amount(45000000))`)
    await db.query(`INSERT INTO payslip.run (month, generated) VALUES ('2027-02', '2026-11-02')`)
    await db.query(slips)
    assert.equal(
      await guard('generates', { month: '2027-02' }),
      '2027-02\'s payslips are in EUR and ISK: a run sums its pay in one currency, and foreign exchange is not yet supported. Pay every salary of the month in one currency.',
    )
  } finally {
    await db.query('ROLLBACK')
  }
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO payslip.run (month, generated) VALUES ('2027-02', '2026-11-02')`)
    await db.query(slips)
    assert.equal(await guard('generates', { month: '2027-02' }), null)
    // Every figure as due, but in krónur, not its salary's euros.
    await db.query(`UPDATE payslip.payslip SET currency = 'ISK' WHERE month = '2027-02'`)
    assert.equal(await guard('generates', { month: '2027-02' }), '2027-02\'s payslips are not what its salaried members are due. Prepare the run again from its salaries.')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('as the app role, a member reads their own salary, payslips and runs; a payroll power reads every one; no one signed in, none', async () => {
  await app.connect()
  await db.query(`CREATE SCHEMA mandate`)
  await db.query(
    `CREATE FUNCTION mandate.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean
     LANGUAGE sql STABLE RETURN actor = 'julien@lanterne.example' AND power = 'approve-payroll'`,
  )
  await db.query(`GRANT USAGE ON SCHEMA mandate TO cella_app`)
  await db.query(
    `CREATE FUNCTION mandate.covered(actor text, power text, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN CASE WHEN mandate.may(actor, power, NULL, NULL, day) THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
  )
  await db.query(`INSERT INTO cella.authority (fn, covered, owner) VALUES ('mandate.may(text, text, bigint, text, date)', 'mandate.covered(text, text, date)', 'test') ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`)
  const chloe = 'chloe@lanterne.example'
  const count = async (sql: string) => Number((await db.query(sql)).rows[0].n)
  for (const table of ['salary', 'payslip']) {
    const mine = await reading(chloe, `SELECT DISTINCT member FROM payslip.${table}`)
    assert.deepEqual(mine, [{ member: chloe }], `Chloé reads her own ${table} alone`)
    assert.equal((await reading('julien@lanterne.example', `SELECT member FROM payslip.${table}`)).length, await count(`SELECT count(*) AS n FROM payslip.${table}`))
    assert.deepEqual(await reading(null, `SELECT member FROM payslip.${table}`), [])
  }
  const paid = await count(`SELECT count(DISTINCT month) AS n FROM payslip.payslip WHERE member = '${chloe}'`)
  assert.equal((await reading(chloe, 'SELECT month FROM payslip.run')).length, paid, 'she reads the runs she is paid in')
  assert.equal((await reading('julien@lanterne.example', 'SELECT month FROM payslip.run')).length, await count('SELECT count(*) AS n FROM payslip.run'))
  assert.equal((await reading('amina@lanterne.example', 'SELECT month FROM payslip.run')).length, 1, 'Amina is paid in December alone')
})

test('a write\'s transaction reads every row, whoever writes, the app\'s role never says it writes, and the guards read every row', async () => {
  const chloe = 'chloe@lanterne.example'
  const all = Number((await db.query('SELECT count(*) AS n FROM payslip.payslip')).rows[0].n)
  // The app's role setting `cella.writing` by hand is refused, and reads
  // no payslip but Chloé's own: only a write the notary began, its
  // signature checked, reads as a write's (e2e notarised).
  await app.query('BEGIN')
  try {
    await app.query(`SELECT set_config('cella.actor', $1, true)`, [chloe])
    await assert.rejects(app.query(`SELECT set_config('cella.writing', 'on', true)`), /permission denied to set parameter "cella.writing"/)
  } finally {
    await app.query('ROLLBACK')
  }
  await app.query('BEGIN')
  try {
    await app.query(`SELECT set_config('cella.actor', $1, true)`, [chloe])
    const members = (await app.query<{ member: string }>('SELECT DISTINCT member FROM payslip.payslip')).rows
    assert.deepEqual(members, [{ member: chloe }], 'Chloé reads her own payslips alone')
    assert.equal((await app.query<{ w: boolean }>('SELECT cella.writing() AS w')).rows[0].w, false)
  } finally {
    await app.query('ROLLBACK')
  }
  // As a write's transaction reads, which a superuser's `cella.writing`
  // stands for below the notary: every payslip, whoever writes.
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL cella.writing = on; SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [chloe])
    assert.equal((await db.query('SELECT member FROM payslip.payslip')).rows.length, all)
  } finally {
    await db.query('ROLLBACK')
  }
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_guards')
    assert.ok((await db.query('SELECT DISTINCT member FROM payslip.salary')).rows.length > 1)
  } finally {
    await db.query('ROLLBACK')
  }
})

// The handlers, each a write signed by a payroll officer who holds
// prepare-payroll, approve-payroll and pay-payroll in the root: a
// generation, an approval and a payment write the run and payslips evolve
// leaves, which their entries replay to, row for row; a write over a run
// prepared, approved or paid already, or not there, or that the rules
// refuse, is refused before the append, an append over a run another
// write approved since its load is refused, and a command on a run or a
// payslip its actor cannot read is refused as one on a run or a payslip
// not there. The terms' ratio is widened first, so Amina's salary keeps
// within it.
const scope = 'handlers.example'
const officer = 'officer@handlers.example'
const stranger = 'stranger@handlers.example'
// A member's reads as the server lends them: each statement in a
// transaction of its own, as the app's role reading for the member, under
// every row-level policy; their write's transaction on the test's
// connection.
const lend = lending({ connect: async () => ({ query: ((text: string, values?: unknown[]) => db.query(text, values)) as Db['query'], release: () => {} }) }, 'cella_app')
const as = (actor: string): Deps => ({ db: lent((fn) => lend(actor, fn)).db, borrow: holding(db as unknown as Db), actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (month) => {
        const loaded = await port.load(month)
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

// A command called with one item, answering its write's outcome.
const once = <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>, input: I, deps: Deps, open: Open) => single(command, open)(input, deps)

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The log's settled entries, in order, as a fold reads them.
const settled = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

let root = ''

test('the handlers sign in as a payroll officer holding the three payroll powers in the root, which enables payslip', async () => {
  await db.query('UPDATE cella.authority SET fn = $1, covered = $2, owner = $3', [authority!.fn, authority!.covered, authority!.owner])
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`UPDATE payslip.terms SET ratio = 2.5`)
  root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, $1)`, [officer])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(officer, 'laptop')).key, officer])
  for (const power of ['prepare-payroll', 'approve-payroll', 'pay-payroll']) {
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ($1, $2, $1)`, [`handlers-${power}`, root])
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ($1, $2, $3, $4, '2025-01-01')`, [`handlers-${power}`, root, power, `m-test/${power}`])
    await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, $3)`, [root, officer, `handlers-${power}`])
  }
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'payslip')`, [root])
})

test('each handler writes the run and payslips evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const run = { month: '2027-03' }
  const made = settledOf<Ran>(await once(generate, run, as(officer), open))
  assert.deepEqual(made, { month: '2027-03', day: '2026-11-02', circle: root, payslips: 3, gross: 700000, currency: 'EUR' })
  assert.equal(settledOf<Ran>(await once(approve, run, as(officer), open)).day, '2026-11-02')
  assert.equal(settledOf<Ran>(await once(pay, run, as(officer), open)).day, '2026-11-02')
  const { rows: slips } = await db.query(
    `SELECT member, currency, cella.minor(gross)::float8 AS gross, cella.minor(net)::float8 AS net FROM payslip.payslip WHERE month = '2027-03' ORDER BY member`,
  )
  assert.deepEqual(slips, [
    { member: 'amina@lanterne.example', currency: 'EUR', gross: 150000, net: 117000 },
    { member: 'camille@lanterne.example', currency: 'EUR', gross: 300000, net: 234000 },
    { member: 'chloe@lanterne.example', currency: 'EUR', gross: 250000, net: 195000 },
  ], 'each payslip takes the figures its member is due')
  const evolved = replay(await settled(), 'EUR').get('2027-03')!
  const { rows: runs } = await db.query(
    `SELECT month, to_char(generated, 'YYYY-MM-DD') AS generated, to_char(approved, 'YYYY-MM-DD') AS approved, approver, to_char(paid, 'YYYY-MM-DD') AS paid
     FROM payslip.run WHERE month = '2027-03'`,
  )
  const { payslips, ...held } = evolved
  assert.deepEqual([held], runs)
  assert.deepEqual(payslips.map((p) => ({ member: p.member, currency: p.currency })), slips.map((p) => ({ member: p.member, currency: p.currency })))
  for (const p of payslips) {
    assert.match(p.gross.commitment ?? '', /^[0-9a-f]{64}$/, `${p.member}'s gross is kept as its commitment`)
  }
})

test('a write over a run prepared, approved or paid already, or not there, or that the rules refuse, is refused before the append', async () => {
  const { open, seen } = counted()
  assert.equal(reason(await once(generate, { month: '2027-03' }, as(officer), open)), 'the 2027-03 run was prepared on 2026-11-02')
  assert.equal(reason(await once(generate, { month: '2024-06' }, as(officer), open)), '2024-06 has no salaried member. Prepare a month whose members hold a salary.')
  assert.equal(reason(await once(approve, { month: '2024-07' }, as(officer), open)), 'no run for 2024-07. Prepare the month\'s run first.')
  assert.equal(reason(await once(pay, { month: '2024-07' }, as(officer), open)), 'no run for 2024-07. Prepare the month\'s run first.')
  assert.equal(reason(await once(approve, { month: '2027-03' }, as(officer), open)), 'the 2027-03 run was approved on 2026-11-02')
  assert.equal(reason(await once(pay, { month: '2027-03' }, as(officer), open)), 'the 2027-03 run was paid on 2026-11-02')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  settledOf(await once(generate, { month: '2027-04' }, as(officer), open))
  assert.equal(reason(await once(pay, { month: '2027-04' }, as(officer), open)), 'the 2027-04 run is not approved')
  assert.equal(
    reason(await write(as(officer), approving({ month: '2027-04' }, 'someone@handlers.example', open))),
    '2027-04\'s run was not approved by this write. Approve a prepared run.',
  )
  assert.equal(seen.appends, 1, 'only the generation reached the append')
})

test('an append over a run another write approved since its load is refused', async () => {
  const { open } = counted(() => db.query(`UPDATE payslip.run SET approved = '2026-11-02', approver = $1 WHERE month = '2027-04'`, [officer]))
  assert.equal(reason(await once(approve, { month: '2027-04' }, as(officer), open)), '2027-04\'s run moved on since it was read')
  const { rows: left } = await db.query(`SELECT to_char(approved, 'YYYY-MM-DD') AS approved FROM payslip.run WHERE month = '2027-04'`)
  assert.deepEqual(left, [{ approved: '2026-11-02' }], 'the other write stands')
})

test('a command on a run or a payslip its actor cannot read is refused as one not there, in the same words, before it writes anything', async () => {
  const { open, seen } = counted()
  const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)
  const before = await entries()
  assert.equal(reason(await once(approve, { month: '2027-03' }, as(stranger), open)), 'no run for 2027-03. Prepare the month\'s run first.')
  assert.equal(reason(await once(approve, { month: '2024-07' }, as(stranger), open)), 'no run for 2024-07. Prepare the month\'s run first.', 'the same words as a run not there')
  assert.equal(reason(await once(pay, { month: '2027-03' }, as(stranger), open)), 'no run for 2027-03. Prepare the month\'s run first.')
  const { rows: [slip] } = await db.query<{ id: string }>(`SELECT id FROM payslip.payslip WHERE month = '2027-03' ORDER BY id LIMIT 1`)
  const saved = await saveBody([{ payslip: slip.id, snapshot: new Uint8Array(), base: '', contributors: [stranger] }], as(stranger), open)
  assert.deepEqual(saved.refused, [{ item: 0, reason: `no payslip ${slip.id}`, fix: null }])
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  assert.equal(await entries(), before, 'nothing is logged')
})

// A call of several runs is one entry, signed once, and stands or falls
// whole (architecture/record-changes.md, "Plural calls").
test('a generation of two months, one with a run already, applies neither and is no entry, each refused by its place', async () => {
  const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)
  const before = await entries()
  const whole = await generate([{ month: '2027-05' }, { month: '2027-03' }], as(officer), postgres)
  assert.deepEqual(whole, {
    applied: [],
    refused: [
      { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' },
      { item: 1, reason: 'the 2027-03 run was prepared on 2026-11-02', fix: null },
    ],
    entry: null,
  })
  assert.equal(await entries(), before, 'nothing applied, so nothing is logged')
  assert.deepEqual((await db.query(`SELECT month FROM payslip.run WHERE month = '2027-05'`)).rows, [], 'the month its rules let stand was rolled back with the call')
  await assert.rejects(pay([{ month: '2027-03' }], as(officer), postgres, { atomic: false }), /declares atomic true, not its caller's choice/)
})
