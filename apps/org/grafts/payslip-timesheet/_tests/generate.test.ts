// Preparing a run from approved time, on a database holding the app's
// core, the payslip and timesheet feats and this graft: the payslip
// feat's own write prepares the run, then the handler loads the minutes
// each payslip's member worked, evolves them by its domain event and
// sets them by payslip's `timing`, in one write whose entry commits to
// each one's minutes; a run is refused while a member's month is not
// approved. Run by `cella test slice payslip-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { generateRun } from '../server/api/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const lea = 'lea@test.example'
const thomas = 'thomas@test.example'
const as: Deps = { db, actor: thomas, sign: signer(scope, thomas, fixture(thomas, 'laptop')) }

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-11-02'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Léa'), ($2, 'Thomas')`, [lea, thomas])
  await db.query(`INSERT INTO payslip.terms (employee, employer, ratio) VALUES (22, 40, 1.6)`)
  await db.query(`INSERT INTO payslip.salary (member, "from", gross) VALUES ($1, '2025-01-01', cella.amount(250000)), ($2, '2025-01-01', cella.amount(250000))`, [lea, thomas])
  await db.query(`INSERT INTO timesheet.entry (member, day, minutes) VALUES ($1, '2026-10-01', 420), ($1, '2026-10-02', 405), ($2, '2026-10-01', 420)`, [lea, thomas])
})

after(async () => {
  await db.end()
})

test('a run is refused while a member\'s month is not approved, leaving no run', async () => {
  const out = await generateRun([{ month: '2026-10' }], as)
  assert.equal(out.entry, null)
  assert.match(out.refused[0]?.reason ?? 'not refused', /is open, not approved: the run waits for it/)
  assert.deepEqual((await db.query(`SELECT month FROM payslip.run`)).rows, [])
})

test('once approved, a run is prepared with each payslip timed by its member\'s minutes, and its entry commits to them and names the circle whose months it read', async () => {
  await db.query(`UPDATE timesheet.period SET submitted = '2026-10-31', approved = '2026-11-01', approver = $1 WHERE month = '2026-10'`, [thomas])
  const out = await generateRun([{ month: '2026-10' }], as)
  assert.deepEqual(out.refused, [])
  assert.notEqual(out.entry, null)
  assert.equal(out.applied[0].minutes, 1245)
  assert.deepEqual((await db.query(`SELECT member, minutes FROM payslip.payslip ORDER BY member`)).rows, [{ member: lea, minutes: 825 }, { member: thomas, minutes: 420 }])
  const { rows } = await db.query<{ form: { timed: { member: string; minutes: Record<string, unknown> }[]; months: string[] } }>(`SELECT form FROM cella.log WHERE op = 'payslip:run:generate'`)
  assert.deepEqual(rows[0].form.timed.map((t) => t.member), [lea, thomas])
  assert.ok(rows[0].form.timed.every((t) => typeof t.minutes === 'object' && t.minutes !== null), 'each payslip\'s minutes are committed to')
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  assert.deepEqual(rows[0].form.months, [`2026-10~${root}`], 'it names the circle whose months it read, the end it binds')
})
