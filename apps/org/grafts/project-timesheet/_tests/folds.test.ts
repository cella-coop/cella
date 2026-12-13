// project-timesheet's fold (`server/drivers/pg/004-folds.sql`), on a database holding
// the app's core, the project and timesheet feats and this graft, in a
// transaction rolled back after: an entry the timesheet feat's fold logged
// booked to the project its entry names, one naming none left the coop's
// own, and one booked to an archived project refused as its handler's
// was; a rate and a cost held to the coop's base, and a project budgeted
// in ISK given no budget nor burn against them; and its spend and cost
// summed by minutes before they round, by the coop's mode. Run by `cella
// test slice project-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const sacha = 'sacha@folded.example'
const commitment = { $commit: 'ab'.repeat(32) }

// Both folds of a log, the feat's then the graft's, as `cella.fold_log`
// runs them.
const fold = async (n: number, payload: Record<string, unknown>) => {
  const entry = { n, op: 'timesheet:entry:log', actor: sacha, date: '2041-01-15', cause: null, payload }
  await db.query('SELECT timesheet.fold_log($1)', [entry])
  await db.query('SELECT project_timesheet.fold_log($1)', [entry])
}
const logged = (entry: string, project?: string) => ({
  entry, circle: 'ag', member: sacha, day: '2041-01-15', minutes: commitment, billable: true, note: commitment, ...(project ? { project } : {}),
})

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('folded-site', 'Folded, site', '2041-01-02')`)
  await db.query(`INSERT INTO project.project (id, title, started, archived) VALUES ('folded-past', 'Folded, past', '2040-01-02', '2040-12-31')`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('an entry folds booked to the project its entry names, one naming none the coop\'s own, one to an archived project refused', async () => {
  await fold(1, logged('9001', 'folded-site'))
  await fold(2, logged('9002'))
  assert.deepEqual((await db.query(`SELECT entry, project FROM project_timesheet.booking WHERE entry IN (9001, 9002)`)).rows, [
    { entry: '9001', project: 'folded-site' },
  ])
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold(3, logged('9003', 'folded-past')), /folded-past was archived on 2040-12-31: it takes no time/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('a rate and a cost are in the coop\'s base, and a project budgeted in another currency has no budget nor burn read against them', async () => {
  for (const table of ['rate', 'cost']) {
    await db.query('SAVEPOINT unlike')
    await assert.rejects(
      db.query(`INSERT INTO project_timesheet.${table} (since, currency, hourly) VALUES ('2041-02-01', 'ISK', cella.amount(12000))`),
      new RegExp(`${table}_in_base`),
    )
    await db.query('ROLLBACK TO SAVEPOINT unlike')
  }
  await db.query(`INSERT INTO project.project (id, title, started, currency, budget) VALUES ('folded-reykjavik', 'Folded, Reykjavík', '2041-01-02', 'ISK', cella.amount(5000000))`)
  const { rows } = await db.query(`SELECT budget, burn FROM project_timesheet.forecasts WHERE project = 'folded-reykjavik'`)
  assert.deepEqual(rows, [{ budget: null, burn: null }])
  const fn = await db.query(`SELECT budget, burn FROM project_timesheet.forecast('2041-01-20') WHERE project = 'folded-reykjavik'`)
  assert.deepEqual(fn.rows, [{ budget: null, burn: null }])
})

test('a project\'s spend and cost sum minutes at the rate before they round, by the coop\'s mode, so twenty minutes at 3 an hour are 1 in every mode, ten a half each mode rounds its own way, and two entries of ten 1 again', async () => {
  await db.query('SAVEPOINT minutes')
  try {
    await db.query(`INSERT INTO project.project (id, title, started) VALUES ('folded-minutes', 'Folded, minutes', '2041-01-02')`)
    await db.query(`INSERT INTO project_timesheet.rate (since, hourly) VALUES ('2041-01-01', cella.amount(3))`)
    await db.query(`INSERT INTO project_timesheet.cost (since, hourly) VALUES ('2041-01-01', cella.amount(3))`)
    await db.query(`INSERT INTO timesheet.entry (id, member, day, minutes) VALUES (9101, $1, '2041-01-15', 20)`, [sacha])
    await db.query(`INSERT INTO project_timesheet.booking (entry, project) VALUES (9101, 'folded-minutes')`)
    for (const mode of ['toward-zero', 'away-from-zero', 'half-even', 'half-away-from-zero']) {
      await db.query('UPDATE cella.jurisdiction SET rounding = $1', [mode])
      const burn = await db.query(`SELECT spent::text, cost::text FROM project_timesheet.burn WHERE project = 'folded-minutes'`)
      assert.deepEqual(burn.rows, [{ spent: '1', cost: '1' }], mode)
      const forecasts = await db.query(`SELECT spent::text, cost::text FROM project_timesheet.forecasts WHERE project = 'folded-minutes'`)
      assert.deepEqual(forecasts.rows, [{ spent: '1', cost: '1' }], mode)
    }
    // Ten minutes more, on another project, at 3 an hour: a half, which
    // each mode rounds its own way.
    await db.query(`INSERT INTO project.project (id, title, started) VALUES ('folded-half', 'Folded, half', '2041-01-02')`)
    await db.query(`INSERT INTO timesheet.entry (id, member, day, minutes) VALUES (9102, $1, '2041-01-15', 10)`, [sacha])
    await db.query(`INSERT INTO project_timesheet.booking (entry, project) VALUES (9102, 'folded-half')`)
    for (const [mode, half] of [['toward-zero', '0'], ['away-from-zero', '1'], ['half-even', '0'], ['half-away-from-zero', '1']]) {
      await db.query('UPDATE cella.jurisdiction SET rounding = $1', [mode])
      const burn = await db.query(`SELECT spent::text, cost::text FROM project_timesheet.burn WHERE project = 'folded-half'`)
      assert.deepEqual(burn.rows, [{ spent: half, cost: half }], mode)
      const forecasts = await db.query(`SELECT spent::text, cost::text FROM project_timesheet.forecasts WHERE project = 'folded-half'`)
      assert.deepEqual(forecasts.rows, [{ spent: half, cost: half }], mode)
    }
    // A second ten minutes on it: two entries, summed before they round,
    // are 1 in every mode, where rounding each half alone would make 0 or
    // 2.
    await db.query(`INSERT INTO timesheet.entry (id, member, day, minutes) VALUES (9103, $1, '2041-01-16', 10)`, [sacha])
    await db.query(`INSERT INTO project_timesheet.booking (entry, project) VALUES (9103, 'folded-half')`)
    for (const mode of ['toward-zero', 'away-from-zero', 'half-even', 'half-away-from-zero']) {
      await db.query('UPDATE cella.jurisdiction SET rounding = $1', [mode])
      const burn = await db.query(`SELECT spent::text, cost::text FROM project_timesheet.burn WHERE project = 'folded-half'`)
      assert.deepEqual(burn.rows, [{ spent: '1', cost: '1' }], mode)
      const forecasts = await db.query(`SELECT spent::text, cost::text FROM project_timesheet.forecasts WHERE project = 'folded-half'`)
      assert.deepEqual(forecasts.rows, [{ spent: '1', cost: '1' }], mode)
    }
  } finally {
    await db.query('ROLLBACK TO SAVEPOINT minutes')
  }
})
