// The periods alone, on a database holding only the app's core and this
// feat: `account.opens` takes a month that keeps the books' months
// following one another, after the latest or before the first, and
// refuses one that leaves a gap or names no period; an append closing a
// period another write closed since its load changes no row. Run by
// `cella test slice account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { postgres } from '../server/drivers/pg/books.ts'

const db = new pg.Client()

const opens = async (month: string) => (await db.query<{ r: string | null }>('SELECT account.opens($1) AS r', [{ month }])).rows[0].r
const open = (month: string) => db.query('INSERT INTO account.period (month) VALUES ($1) ON CONFLICT DO NOTHING', [month])

// The slice's other tests share the database, and run beside this one, so
// what this one writes is rolled back after it, and the periods are locked
// until then: report.test's months land before or after, never between.
before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query('LOCK TABLE account.period IN EXCLUSIVE MODE')
  await db.query('DELETE FROM account.period')
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('the first month opens alone, and each next one after the latest', async () => {
  await open('2026-11')
  assert.equal(await opens('2026-11'), null)
  await open('2026-12')
  await open('2027-01')
  assert.equal(await opens('2027-01'), null)
  await open('2027-01')
  assert.equal(await opens('2027-01'), null, 'opening a month twice changes nothing')
})

test('a month that leaves a gap is refused, and one that names no period', async () => {
  await open('2027-03')
  assert.equal(await opens('2027-03'), '2027-03 leaves a gap: the books would hold 4 periods over 5 months, and they follow one another with no gap. Open the month after the latest, or before the first.')
  await db.query(`DELETE FROM account.period WHERE month = '2027-03'`)
  assert.equal(await opens('2027-04'), 'no period 2027-04. Name a month the books hold.')
})

test('an append closing a period another write closed since its load changes no row', async () => {
  await open('2027-04')
  const books = postgres(db)
  await db.query(`UPDATE account.period SET closed = '2027-05-02' WHERE month = '2027-04'`)
  assert.equal(await books.appendPeriod({ month: '2027-04', closed: '2027-05-03' }, { month: '2027-04', closed: null }), false)
  const { rows } = await db.query<{ closed: string }>(`SELECT to_char(closed, 'YYYY-MM-DD') AS closed FROM account.period WHERE month = '2027-04'`)
  assert.equal(rows[0].closed, '2027-05-02', 'the other close stands')
  assert.equal(await books.appendPeriod({ month: '2027-04', closed: null }, null), false, 'opening a month the books hold inserts nothing')
})
