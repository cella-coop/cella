// A distribution's year's rate of interest and art. 14's ceiling at the
// assembly that approves it, the year after, read through returns' and
// account's published queries: 2025's, under terms paying 3.5 %, beside
// the 5.3633333333333333 % ceiling at the 2026 assembly, shown 5.36; 2023's,
// whose 2024 assembly reads a year of the TMO not held, naming 2021; and
// a distribution not there as null. The slice's other tests share the
// database, so this one keeps to distributions of its own.
// Run by `cella test slice account-returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db } from '@cella/org-db'
import { ceilings } from '../server/drivers/pg/ceiling.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO returns.terms (id, policy, "from", salary, capital, interest, adopted) VALUES ('c2023', 'c2023', 2023, 100, 50, 3.5, '2023-03-01')`)
  await db.query(`INSERT INTO returns.distribution (id, year, surplus, basis) VALUES ('c2025', 2025, cella.amount(200000), 'salary'), ('c2023', 2023, cella.amount(200000), 'salary')`)
})

after(async () => {
  await db.end()
})

test('a distribution reads its year\'s rate beside the ceiling at the assembly the year after, or the year of the TMO missing', async () => {
  const read = await ceilings(db as unknown as Db, ['c2025', 'c2023', 'c1999'])
  assert.deepEqual(read, [
    { year: 2025, rate: '3.5', assembly: 2026, ceiling: '5.3633333333333333', shown: '5.36', missing: null },
    { year: 2023, rate: '3.5', assembly: 2024, ceiling: null, shown: null, missing: 2021 },
    null,
  ])
})
