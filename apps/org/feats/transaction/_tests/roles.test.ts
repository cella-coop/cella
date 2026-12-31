// The journal's account roles: `transaction.code(role)` gives each role
// the code France's data maps it to, the one `cella migrate` wrote from
// the build into the jurisdiction data, the same as `codes` reads for a
// handler; and a role the data does not map, or data the build does not
// hold, is refused by name. A build holding Spain's data reads Spain's
// codes for every role alike, one holding the United States' or Canada's
// their customary codes, and one holding the UK's the UK's. Each levy's
// accounts are the VAT's roles and, for each levy the data stacks on it,
// its own: Quebec's QST in 2210 and 1260, a retail sales tax payable in
// 2220 that no credit recovers; a levy the data maps no account to is
// refused by name. Run by `cella test slice transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { codes } from '@cella/org-transaction/api'
import { roles } from '@cella/org-transaction/models'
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

test('each role is France\'s code, as SQL and a handler read it from the build\'s data', async () => {
  assert.deepEqual(Object.keys(fr.FR.codes).sort(), [...roles].sort())
  const { rows } = await db.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), fr.FR.codes)
  assert.deepEqual(await codes(db, roles), fr.FR.codes)
  assert.deepEqual(await codes(db, ['supplier', 'bank']), { supplier: '401', bank: '512' })
})

test('a role the data does not map, or data the build does not hold, is refused by name', async () => {
  await db.query('BEGIN')
  try {
    assert.match(await refusal(`SELECT transaction.code('till')`), /the jurisdiction's chart maps no account to the role till/)
    await db.query(`DELETE FROM cella.jurisdiction_data WHERE slice = 'transaction'`)
    assert.match(await refusal(`SELECT transaction.code('bank')`), /the build holds no jurisdiction data for transaction/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding Spain\'s data reads Spain\'s code for every role, as SQL and a handler read it', async () => {
  assert.deepEqual(Object.keys(es.ES.codes).sort(), [...roles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [es.ES])
    const { rows } = await db.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), es.ES.codes)
    assert.deepEqual(await codes(db, ['supplier', 'bank', 'vat-collected']), { supplier: '400', bank: '572', 'vat-collected': '477' })
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding the United States\' data reads its customary code for every role, as SQL and a handler read it', async () => {
  assert.deepEqual(Object.keys(us.US.codes).sort(), [...roles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [us.US])
    const { rows } = await db.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), us.US.codes)
    assert.deepEqual(await codes(db, ['supplier', 'bank', 'vat-collected']), { supplier: '2000', bank: '1010', 'vat-collected': '2200' })
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding the UK\'s data reads the UK\'s code for every role, as SQL and a handler read it', async () => {
  assert.deepEqual(Object.keys(gb.GB.codes).sort(), [...roles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [gb.GB])
    const { rows } = await db.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), gb.GB.codes)
    assert.deepEqual(await codes(db, ['supplier', 'bank', 'vat-collected']), { supplier: '2100', bank: '1200', 'vat-collected': '2200' })
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a build holding Canada\'s data reads its customary code for every role, its GST or HST owed in 2200, as SQL and a handler read it', async () => {
  assert.deepEqual(Object.keys(ca.CA.codes).sort(), [...roles].sort())
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [ca.CA])
    const { rows } = await db.query<{ role: string; code: string }>('SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r', [roles])
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.role, r.code])), ca.CA.codes)
    assert.deepEqual(await codes(db, ['supplier', 'bank', 'vat-collected']), { supplier: '2000', bank: '1010', 'vat-collected': '2200' })
  } finally {
    await db.query('ROLLBACK')
  }
})

// A province's data merged on its country's, as the registry merges the
// levels a coop's record names, the most specific winning.
const merged = (province: keyof typeof ca) => ({ ...ca.CA, ...ca[province] })

test('each levy posts to its own accounts: France\'s VAT to its roles, Quebec\'s QST beside the GST to its own, a retail sales tax to one payable and no credit', async () => {
  const levies = async () =>
    (await db.query<{ levy: string; kind: string; code: string }>('SELECT levy, kind, code FROM transaction.levies() ORDER BY levy, kind')).rows.map((r) => `${r.levy} ${r.kind} ${r.code}`)
  assert.deepEqual(await levies(), ['vat collected 44571', 'vat deductible 44566'])
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [merged('CA-QC')])
    assert.deepEqual(await levies(), ['qst collected 2210', 'qst deductible 1260', 'vat collected 2200', 'vat deductible 1250'])
    assert.deepEqual((await db.query(`SELECT transaction.levy_code('qst', 'collected') AS c, transaction.levy_code('vat', 'deductible') AS d`)).rows[0], { c: '2210', d: '1250' })
    assert.match(await refusal(`SELECT transaction.levy_code('pst', 'collected')`), /the jurisdiction's chart maps no account to the levy pst/)
    assert.match(await refusal(`SELECT transaction.levy_code('qst', 'owed')`), /a levy posts what a sale collects, collected, or what a purchase paid, deductible, not owed/)
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [merged('CA-BC')])
    assert.deepEqual(await levies(), ['pst collected 2220', 'vat collected 2200', 'vat deductible 1250'])
    assert.deepEqual((await db.query(`SELECT transaction.levy_code('pst', 'deductible') AS d`)).rows[0], { d: null })
    // Ontario stacks none: its HST is its VAT, in the GST's accounts.
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [ca.CA])
    assert.deepEqual(await levies(), ['vat collected 2200', 'vat deductible 1250'])
  } finally {
    await db.query('ROLLBACK')
  }
})
