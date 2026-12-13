// The chart's account roles: `account.code(role)` gives each role the
// code France's data maps it to, the one `cella migrate` wrote from the
// build into the jurisdiction data; and a role the data does not map, or
// data the build does not hold, is refused by name. Run by `cella test
// slice account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { chartRoles } from '@cella/org-account/models'
import fr from '../shared/models/jurisdictions/fr.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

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

test('each role is France\'s code, as SQL reads it from the build\'s data', async () => {
  assert.deepEqual(Object.keys(fr.FR.codes).sort(), [...chartRoles].sort())
  const { rows } = await db.query<{ role: string; code: string }>('SELECT r AS role, account.code(r) AS code FROM unnest($1::text[]) r', [chartRoles])
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), fr.FR.codes)
})

test('a role the data does not map, or data the build does not hold, is refused by name', async () => {
  await db.query('BEGIN')
  try {
    assert.match(await refusal(`SELECT account.code('bank')`), /the jurisdiction's chart maps no account to the role bank/)
    await db.query(`DELETE FROM cella.jurisdiction_data WHERE slice = 'account'`)
    assert.match(await refusal(`SELECT account.code('paid-capital')`), /the build holds no jurisdiction data for account/)
  } finally {
    await db.query('ROLLBACK')
  }
})
