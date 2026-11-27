// The chart's account roles: `account.code(role)` gives each role the
// code France's data maps it to, the one `cella migrate` wrote from the
// build into the jurisdiction data; and a role the data does not map, or
// data the build does not hold, is refused by name. A build holding
// Spain's data reads Spain's code alike, one holding the United States'
// or Canada's 3100, and one holding the UK's the UK's. Run by `cella test slice
// account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { chartRoles } from '@cella/org-account/models'
import es from '../shared/models/jurisdictions/es.ts'
import gb from '../shared/models/jurisdictions/gb.ts'
import fr from '../shared/models/jurisdictions/fr.ts'
import us from '../shared/models/jurisdictions/us.ts'
import ca from '../shared/models/jurisdictions/ca.ts'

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

test('a build holding Spain\'s data reads Spain\'s code, the capital social', async () => {
  assert.deepEqual(Object.keys(es.ES.codes).sort(), [...chartRoles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'account'`, [es.ES])
    assert.deepEqual((await db.query(`SELECT account.code('paid-capital') AS code`)).rows, [{ code: '100' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding the United States\' data reads its code, 3100, in every state', async () => {
  assert.deepEqual(Object.keys(us.US.codes).sort(), [...chartRoles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'account'`, [{ ...us.US, ...us['US-CA'] }])
    assert.deepEqual((await db.query(`SELECT account.code('paid-capital') AS code`)).rows, [{ code: '3100' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding the UK\'s data reads the UK\'s code, share capital', async () => {
  assert.deepEqual(Object.keys(gb.GB.codes).sort(), [...chartRoles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'account'`, [gb.GB])
    assert.deepEqual((await db.query(`SELECT account.code('paid-capital') AS code`)).rows, [{ code: '3000' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding Canada\'s data reads its code, 3100, and holds no ceiling on what the capital earns', async () => {
  assert.deepEqual(Object.keys(ca.CA.codes).sort(), [...chartRoles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'account'`, [ca.CA])
    assert.deepEqual((await db.query(`SELECT account.code('paid-capital') AS code`)).rows, [{ code: '3100' }])
    assert.deepEqual((await db.query('SELECT ceiling, missing FROM account.ceiling(2027)')).rows, [{ ceiling: null, missing: null }])
  } finally {
    await db.query('ROLLBACK')
  }
})
