// The coop's jurisdiction record, core's one row that `cella migrate`
// writes from app.toml: its base currency is `cella.base()` and the
// libraries' `base` alike, its fiscal year runs from the day it names, and
// its hierarchy holds a subdivision within its country. Run by
// `cella test slice db`, on a database holding only the app's core.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base } from '../src/money.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

// Runs `body` in a transaction it rolls back, so the record stays as
// `cella migrate` wrote it.
async function undone(body: () => Promise<void>) {
  await db.query('BEGIN')
  try {
    await body()
  } finally {
    await db.query('ROLLBACK')
  }
}
const refusal = async (sql: string) => {
  await db.query('SAVEPOINT s')
  try {
    await db.query(sql)
    return 'not refused'
  } catch (e) {
    return (e as Error).message
  } finally {
    await db.query('ROLLBACK TO SAVEPOINT s')
  }
}

test('Lanterne\'s record is France, the euro and a calendar year, the base the libraries read', async () => {
  const { rows } = await db.query('SELECT country, subdivision, locality, currency, fiscal_month, fiscal_day, cella.base() AS base FROM cella.jurisdiction')
  assert.deepEqual(rows, [{ country: 'FR', subdivision: null, locality: null, currency: 'EUR', fiscal_month: 1, fiscal_day: 1, base: 'EUR' }])
  assert.equal(base, rows[0].base)
})

test('the fiscal year a day falls in runs from the day the record names to the next', async () => {
  const year = async (day: string) => (await db.query<{ y: string }>('SELECT cella.fiscal_year($1)::text AS y', [day])).rows[0].y
  assert.equal(await year('2026-12-04'), '[2026-01-01,2027-01-01)')
  await undone(async () => {
    await db.query('UPDATE cella.jurisdiction SET fiscal_month = 4, fiscal_day = 1')
    assert.equal(await year('2026-12-04'), '[2026-04-01,2027-04-01)')
    assert.equal(await year('2026-03-31'), '[2025-04-01,2026-04-01)')
    assert.equal(await year('2026-04-01'), '[2026-04-01,2027-04-01)')
  })
})

test('a subdivision sits in its country, a currency is one the notary holds, and a start day is in its month', async () => {
  await undone(async () => {
    assert.equal(await refusal(`UPDATE cella.jurisdiction SET country = 'US', subdivision = 'US-CA', locality = 'San Francisco', currency = 'USD'`), 'not refused')
    assert.match(await refusal(`UPDATE cella.jurisdiction SET subdivision = 'CA-QC'`), /jurisdiction_check|check constraint/)
    assert.match(await refusal(`UPDATE cella.jurisdiction SET currency = 'ZZZ'`), /foreign key/)
    assert.match(await refusal(`UPDATE cella.jurisdiction SET fiscal_month = 2, fiscal_day = 29`), /check constraint/)
    assert.match(await refusal(`INSERT INTO cella.jurisdiction (one, country, currency) VALUES (true, 'ES', 'EUR')`), /duplicate key/)
  })
})

test('a database with no record names no base currency, never guessing one', async () => {
  await undone(async () => {
    await db.query('DELETE FROM cella.jurisdiction')
    assert.match(await refusal('SELECT cella.base()'), /the coop has no jurisdiction record, so no base currency/)
  })
})
