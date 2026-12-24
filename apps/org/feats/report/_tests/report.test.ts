// The saved reports alone, on a database holding only the app's core and
// this feat: the four the feat draws itself are there, owned by no one; a
// member saves a custom report under their own address on the verdict
// date and saves it again, the save writing what evolve leaves, which its
// entries replay to; another's and a built-in one are refused by report's
// rules before the append, one breaking what the table holds in words
// that say how to fix it, and one reading no view by the guard; an append
// over a report another write saved since its load is refused; the
// thresholds are published; a call of several saves is one entry, signed
// once, each item alone, one the port refuses refused by its place, and a
// body's save all or nothing. What a
// report reads through the port is the e2e scenario `reports`'s. Run by
// `cella test slice report`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, write, type Db, type Deps } from '@cella/org-db'
import type { Analytics } from '@cella/org-analytics'
import { fixture, signer } from '@cella/org-sign'
import { report as reading, reports, saving, slug } from '../server/api/index.ts'
import { replay, type Entry, type Save } from '../shared/models/index.ts'
import { save, saving as handled } from '../server/handlers/save.ts'
import { actions } from '../shared/models/commands.ts'
import { postgres } from '../server/drivers/pg/reports.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const camille = 'camille@test.example'
const sofia = 'sofia@test.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })

// A report by its id, or null where there is none.
const report = async (db: Db, id: string) => (await reading(db, [id]))[0] ?? null

const budgets: Save = {
  id: 'budgets-by-circle',
  title: 'Budgets by circle',
  caption: '',
  definition: { from: { p: 'project.projects' }, fields: ['p.circle'], measures: { budget: { fn: 'sum', of: 'p.budget' } }, chart: { by: 'p.circle', value: 'budget' } },
}

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two: on the test's
// connection, since a load runs before the write's transaction.
const counted = (after?: () => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.()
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

// The log's settled entries, in order, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

// A member's report as `report.report` holds it, but its body and circle.
const row = async (id: string) =>
  (
    await db.query(
      `SELECT id, title, caption, definition::jsonb AS definition, owner, to_char(saved, 'YYYY-MM-DD') AS saved FROM report.report WHERE id = $1`,
      [id],
    )
  ).rows[0]

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-30'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
})

after(async () => {
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('account', 'project', 'expense_invoice_project_timesheet')`)
  assert.deepEqual(rows, [])
})

test('the four reports the feat draws itself are there, owned by no one', async () => {
  const all = await reports(db)
  assert.deepEqual(
    all.map((r) => [r.id, r.kind, r.owner]),
    [
      ['income', 'income', null],
      ['balance', 'balance', null],
      ['margins', 'margins', null],
      ['federation', 'federation', null],
    ],
  )
})

test('a member saves a custom report as their own on the verdict date, and saves it again', async () => {
  const out = await write(as(camille), saving(budgets, camille))
  assert.equal(out.state, 'settled', out.state === 'refused' ? out.reason : '')
  const saved = await report(db, budgets.id)
  assert.equal(saved?.owner, camille)
  assert.equal(saved?.saved, '2026-10-30')
  assert.deepEqual(saved?.definition, budgets.definition)
  const again = await write(as(camille), saving({ ...budgets, caption: 'Each circle\'s projects\' budgets' }, camille))
  assert.equal(again.state, 'settled', again.state === 'refused' ? again.reason : '')
  assert.equal((await report(db, budgets.id))?.caption, 'Each circle\'s projects\' budgets')
  assert.equal(slug('Marges par cercle, 2026'), 'marges-par-cercle-2026')
})

test('another member\'s report, a built-in one and one reading no view are refused', async () => {
  const theirs = await write(as(sofia), saving({ ...budgets, title: 'Mine now' }, sofia))
  assert.equal(reason(theirs), 'budgets-by-circle is another member\'s report, not the actor\'s. Save it under another id.')
  assert.equal((await report(db, budgets.id))?.title, 'Budgets by circle')
  const builtin = await write(as(sofia), saving({ ...budgets, id: 'margins' }, sofia))
  assert.equal(reason(builtin), 'margins is a report the feat draws itself, saved by no one. Save a report of your own.')
  const empty = await write(as(sofia), saving({ ...budgets, id: 'nothing', definition: { from: {} } }, sofia))
  assert.equal(empty.state, 'refused')
  assert.match(empty.state === 'refused' ? empty.reason : '', /^nothing reads no view\. Read at least one view\.$/)
  assert.equal(await report(db, 'nothing'), null)
})

test('a save writes the report evolve leaves, which the log replays to', async () => {
  const { open, seen } = counted()
  const hours: Save = { ...budgets, id: 'hours-by-month', title: 'Hours by month' }
  assert.equal(reason(await write(as(camille), handled(hours, camille, open))), 'settled')
  assert.equal(reason(await write(as(camille), handled({ ...hours, caption: 'Each month\'s hours' }, camille, open))), 'settled')
  assert.equal(seen.appends, 2)
  const s = replay(await logged())
  for (const id of ['budgets-by-circle', 'hours-by-month']) {
    const r = s.get(id)
    assert.ok(r, `the log replays ${id}`)
    assert.deepEqual({ ...r, definition: JSON.parse(JSON.stringify(r.definition)) }, await row(id), id)
  }
  assert.equal((await row('hours-by-month')).caption, 'Each month\'s hours')
})

test('another member\'s report, a built-in one and one breaking what the table holds are refused before the append', async () => {
  const { open, seen } = counted()
  assert.equal(reason(await write(as(sofia), handled({ ...budgets, title: 'Mine now' }, sofia, open))), 'budgets-by-circle is another member\'s report, not the actor\'s. Save it under another id.')
  assert.equal(reason(await write(as(sofia), handled({ ...budgets, id: 'income' }, sofia, open))), 'income is a report the feat draws itself, saved by no one. Save a report of your own.')
  assert.equal(reason(await write(as(sofia), handled({ ...budgets, id: 'Not An Id' }, sofia, open))), '"Not An Id" is no report\'s id: name it in lower-case letters, digits and hyphens')
  assert.equal(reason(await write(as(camille), handled({ ...budgets, title: '' }, camille, open))), 'budgets-by-circle has an empty title: give it a title')
  assert.equal(seen.appends, 0)
  assert.equal((await row('budgets-by-circle')).title, 'Budgets by circle')
})

test('an append over a report another write saved since its load is refused', async () => {
  const moved = counted(() => db.query(`UPDATE report.report SET caption = 'moved' WHERE id = 'hours-by-month'`))
  assert.equal(
    reason(await write(as(camille), handled({ ...budgets, id: 'hours-by-month', title: 'Hours' }, camille, moved.open))),
    'hours-by-month was saved by another write since it was read: read it again and save it',
  )
  assert.equal((await row('hours-by-month')).caption, 'moved', 'the other write stands')
  assert.equal((await row('hours-by-month')).title, 'Hours by month')
  const raced = counted(() =>
    db.query(`INSERT INTO report.report (id, title, definition, owner, saved) VALUES ('raced', 'Raced', '{"from": {"p": "project.projects"}}', $1, '2026-10-30')`, [sofia]),
  )
  assert.equal(
    reason(await write(as(camille), handled({ ...budgets, id: 'raced', title: 'Raced' }, camille, raced.open))),
    'raced was saved by another write since it was read: read it again and save it',
  )
  assert.equal((await report(db, 'raced'))?.owner, sofia, 'the other write stands')
})

// The port, its catalog the one view the saves here read.
const port: Analytics = {
  catalog: async () => ({
    'project.projects': {
      audience: { kind: 'scoped', circle: 'circle', whose: null },
      columns: { circle: { type: 'text', personal: false }, budget: { type: 'integer', personal: false } },
    },
  }),
  run: async () => {
    throw new Error('a save runs no report')
  },
}

const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)

test('a save of several is one entry, applying each report the port and its handler let stand and naming each refused by place', async () => {
  const before = await entries()
  const lines: Save = { id: 'lines', title: 'Lines', caption: '', definition: { from: { l: 'transaction.line' }, fields: ['l.amount'] } }
  const out = await save(
    [{ ...budgets, id: 'budgets-again', title: 'Budgets again' }, lines, { ...budgets, id: 'income' }, { ...budgets, id: 'budgets-thrice', title: 'Budgets thrice' }],
    as(camille),
    port,
    postgres,
  )
  assert.deepEqual(out.applied.map((s) => s.report), ['budgets-again', 'budgets-thrice'], JSON.stringify(out.refused))
  assert.deepEqual(out.refused.map((r) => r.item), [1, 2])
  assert.match(out.refused[0].reason, /^the analytics port refuses this report: transaction\.line is no view the slices publish/)
  assert.deepEqual(out.refused[1], { item: 2, reason: 'income is a report the feat draws itself, saved by no one', fix: 'Save a report of your own.' })
  assert.equal(await entries(), before + 1, 'one entry for the call')
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 4, 'the entry holds every item in its place')
  assert.equal(await report(db, 'lines'), null)
  assert.deepEqual((await report(db, 'budgets-thrice'))?.definition, { ...budgets.definition, columns: ['p.circle', 'budget'] }, 'saved naming its columns\' order')
})

test('a save declares each item alone and a body\'s save all or nothing, and neither takes its caller\'s word', async () => {
  assert.equal(atomic(actions['report:report:save']), false)
  assert.equal(atomic(actions['report:body:save-body']), true)
  await assert.rejects(save([budgets], as(camille), port, postgres, { atomic: true }), /declares atomic false, not its caller's choice/)
})

test('the thresholds are published to the analytics role, and nothing else of the feat', async () => {
  await db.query(`INSERT INTO report.threshold (since, burn, margin) VALUES ('2026-01-01', 90, 20)`)
  const analytics = new pg.Client({ user: 'cella_analytics' })
  await analytics.connect()
  try {
    assert.deepEqual((await analytics.query('SELECT since::text, burn, margin FROM report.thresholds')).rows, [{ since: '2026-01-01', burn: '90', margin: '20' }])
    await assert.rejects(analytics.query('SELECT * FROM report.report'), /permission denied/)
  } finally {
    await analytics.end()
  }
})
