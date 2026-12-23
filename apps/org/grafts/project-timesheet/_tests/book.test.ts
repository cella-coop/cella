// Booking time to a project, on a database holding the app's core, the
// project and timesheet feats and this graft: the timesheet feat's log
// makes the entry, then the handler loads its booking, evolves it by its
// domain event and appends it, in one write; an archived project is
// refused by the graft's trigger, leaving neither entry nor booking. Run
// by `cella test slice project-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { logEntry } from '../server/api/index.ts'
import { projectOf } from '../server/drivers/pg/booking.ts'

const db = new pg.Client()
const scope = 'test.example'
const lea = 'lea@test.example'
const as: Deps = { db, actor: lea, sign: signer(scope, lea, fixture(lea, 'laptop')) }
const booked = async () => (await db.query<{ entry: string; project: string }>('SELECT entry::text AS entry, project FROM project_timesheet.booking ORDER BY entry')).rows

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Léa')`, [lea])
  await db.query(`INSERT INTO project.project (id, title, started, archived) VALUES ('shop', 'Online shop', '2026-09-01', NULL), ('catalogue', 'Catalogue', '2026-06-01', '2026-09-30')`)
})

after(async () => {
  await db.end()
})

test('time logged against a project is logged and booked to it in one write', async () => {
  const out = await logEntry([{ member: lea, day: '2026-10-22', minutes: 180, billable: true, project: 'shop' }], as)
  assert.deepEqual(out.refused, [])
  assert.equal(out.applied[0].project, 'shop')
  assert.deepEqual(await booked(), [{ entry: String(out.applied[0].entry), project: 'shop' }])
  const { rows } = await db.query<{ form: Record<string, unknown> }>(`SELECT form FROM cella.log WHERE op = 'timesheet:entry:log' ORDER BY n`)
  assert.deepEqual(rows.map((r) => r.form.project), ['shop'])
})

test('time against an archived project is refused by the trigger, leaving no entry and no booking', async () => {
  const { rows: [{ count: before }] } = await db.query<{ count: string }>('SELECT count(*) FROM timesheet.entry')
  const out = await logEntry([{ member: lea, day: '2026-10-23', minutes: 60, billable: true, project: 'catalogue' }], as)
  assert.equal(out.entry, null)
  assert.match(out.refused[0]?.reason ?? 'not refused', /catalogue was archived on 2026-09-30: it takes no time/)
  const { rows: [{ count: after }] } = await db.query<{ count: string }>('SELECT count(*) FROM timesheet.entry')
  assert.equal(after, before)
  assert.equal((await booked()).length, 1)
})

test('a call of several books each entry alone, as the log declares, in one entry: the archived project\'s refused by its place', async () => {
  const out = await logEntry([
    { member: lea, day: '2026-10-23', minutes: 90, billable: true, project: 'shop' },
    { member: lea, day: '2026-10-23', minutes: 30, billable: true, project: 'catalogue' },
  ], as)
  assert.notEqual(out.entry, null)
  assert.deepEqual(out.applied.map((b) => b.project), ['shop'])
  assert.deepEqual(out.refused.map((r) => r.item), [1])
  assert.match(out.refused[0].reason, /catalogue was archived on 2026-09-30: it takes no time/)
  assert.deepEqual((await booked()).map((b) => b.project), ['shop', 'shop'])
})

test('a booked entry and its project read as their reader: one who reads neither the time nor the project reads none', async () => {
  const costed = async () => (await db.query('SELECT entry FROM project_timesheet.costed')).rows
  const projects = async () => (await db.query(projectOf)).rows
  assert.notDeepEqual(await costed(), [])
  assert.notDeepEqual(await projects(), [])
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@test.example', true)`)
    assert.deepEqual(await costed(), [])
    assert.deepEqual(await projects(), [])
  } finally {
    await db.query('ROLLBACK')
  }
})
