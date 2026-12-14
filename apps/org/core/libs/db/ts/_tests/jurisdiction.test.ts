// The coop's jurisdiction record, core's one row that `cella migrate`
// writes from app.toml: its base currency is `cella.base()` and the
// libraries' `base` alike, its fiscal year runs from the day it names, and
// its hierarchy holds a subdivision within its country, and money rounds
// by its mode, in SQL and in TypeScript alike. Run by
// `cella test slice db`, on a database holding only the app's core.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base, divided, round, rounding, type Rounding } from '../src/money.ts'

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
  const { rows } = await db.query('SELECT country, subdivision, locality, currency, fiscal_month, fiscal_day, rounding, cella.base() AS base FROM cella.jurisdiction')
  assert.deepEqual(rows, [{ country: 'FR', subdivision: null, locality: null, currency: 'EUR', fiscal_month: 1, fiscal_day: 1, rounding: 'half-away-from-zero', base: 'EUR' }])
  assert.equal(base, rows[0].base)
  assert.equal(rounding, rows[0].rounding)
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

test('a rounding names its mode, and SQL and TypeScript round alike by each', async () => {
  const modes: Rounding[] = ['half-away-from-zero', 'half-even', 'toward-zero', 'away-from-zero']
  const xs = ['2.5', '-2.5', '3.5', '-3.5', '2.4', '-2.6', '0.5', '-0.5', '7', '1.0001', '-1.9999']
  const { rows } = await db.query<{ mode: Rounding; x: string; r: string }>(
    'SELECT m AS mode, x::text AS x, cella.round(x, m)::text AS r FROM unnest($1::text[]) m, unnest($2::numeric[]) x',
    [modes, xs],
  )
  const want: Record<Rounding, number[]> = {
    'half-away-from-zero': [3, -3, 4, -4, 2, -3, 1, -1, 7, 1, -2],
    'half-even': [2, -2, 4, -4, 2, -3, 0, 0, 7, 1, -2],
    'toward-zero': [2, -2, 3, -3, 2, -2, 0, 0, 7, 1, -1],
    'away-from-zero': [3, -3, 4, -4, 3, -3, 1, -1, 7, 2, -2],
  }
  for (const r of rows) {
    const at = xs.indexOf(r.x)
    assert.equal(Number(r.r), want[r.mode][at], `cella.round(${r.x}, ${r.mode})`)
    assert.equal(round(Number(r.x), r.mode), want[r.mode][at], `round(${r.x}, ${r.mode})`)
  }
  assert.equal(rows.length, modes.length * xs.length)
  await undone(async () => {
    assert.match(await refusal(`SELECT cella.round(2.5, 'up')`), /no rounding mode up: name one of half-away-from-zero, half-even, toward-zero, away-from-zero/)
    assert.match(await refusal(`UPDATE cella.jurisdiction SET rounding = 'up'`), /check constraint/)
  })
})

test('a document\'s lines round by the record\'s mode', async () => {
  const lines = async () => (await db.query<{ a: string; v: string }>('SELECT cella.line_amount(2.5, 1)::text AS a, cella.line_vat(25, 10)::text AS v')).rows[0]
  assert.deepEqual(await lines(), { a: '3', v: '3' })
  await undone(async () => {
    await db.query(`UPDATE cella.jurisdiction SET rounding = 'half-even'`)
    assert.deepEqual(await lines(), { a: '2', v: '2' })
  })
})

test('minor units divided by a decimal round exactly as SQL rounds the numeric quotient, never through a float', async () => {
  const pairs: [number, string][] = [[7, '0.28'], [10, '4'], [-10, '4'], [1, '3'], [2, '3'], [5, '0.5000'], [7, '2'], [9, '2'], [123456, '0.3333']]
  for (const mode of ['half-away-from-zero', 'half-even', 'toward-zero', 'away-from-zero'] as Rounding[]) {
    for (const [whole, by] of pairs) {
      const sql = (await db.query<{ r: string }>('SELECT cella.round($1::bigint / $2::numeric, $3)::text AS r', [whole, by, mode])).rows[0].r
      assert.equal(divided(whole, by, mode), Number(sql), `${whole} / ${by}, ${mode}`)
    }
  }
  assert.equal(divided(7, '0.28', 'toward-zero'), 25)
  assert.throws(() => divided(1, '0'), /cannot be divided by nothing/)
  assert.throws(() => divided(2 ** 53, '1'), /no whole number of minor units an amount may be/)
  assert.throws(() => divided(Number.MAX_SAFE_INTEGER, '0.5'), /is more than an amount may be/)
})
