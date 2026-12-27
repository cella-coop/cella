// Batch mandates, alone, on a database holding only the app's core: a
// mandate for `import` marking a key, a source and slices is scoped to
// one batch, its terms copied into `circle.batch` as it is adopted, and
// the notary opens the batch only under it while it stands, retiring the
// key as it does, so a second batch under it is refused. Run by `cella
// test slice circle-policy`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

const key = 'ab'.repeat(32)
const other = 'cd'.repeat(32)
const batch = (k: string, slices = 'person, circle') =>
  `The {circle: operations} circle holds {power: import}, to import {source: members.csv} into {slices: ${slices}} once, by the key {key: ${k}}`
const flaw = async (marked: object) => (await db.query<{ r: string | null }>('SELECT circle_policy.mandate_flaw($1) AS r', [marked])).rows[0].r
const grants = async (policy: string) => (await db.query<{ r: string | null }>('SELECT circle_policy.grants($1) AS r', [{ policy }])).rows[0].r
const adopt = async (wording: string, n: number) =>
  (
    await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'mandate', $1, NULL, 'm-2026-030', $2, cella.verdict_date(), NULL, NULL) AS id`, [
      wording,
      n,
    ])
  ).rows[0].id
const open = async (k: string, source: string, slices: string[]) =>
  (await db.query<{ id: string }>(`SELECT cella.open_import(decode($1, 'hex'), $2, $3) AS id`, [k, source, slices])).rows[0].id
const refusal = async (k: string, source: string, slices: string[]) => {
  await db.query('SAVEPOINT open')
  try {
    await open(k, source, slices)
  } catch (e) {
    const err = e as { code?: string; message: string }
    assert.equal(err.code, '09000')
    return err.message
  } finally {
    await db.query('ROLLBACK TO SAVEPOINT open')
  }
  return null
}

const staged = async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('operations', 'Operations') ON CONFLICT DO NOTHING`)
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-11-27'`)
})

after(async () => {
  await db.end()
})

test('a batch mandate is for import and marks its key, its source and the slices the scope has, all three', async () => {
  await staged()
  try {
    const terms = { circle: 'operations', power: 'import', key, source: 'members.csv', slices: 'person, circle' }
    assert.equal(await flaw(terms), null)
    // A mandate for import marking no batch is the power batches are granted under.
    assert.equal(await flaw({ circle: 'operations', power: 'import' }), null)
    assert.match((await flaw({ ...terms, source: undefined })) ?? '', /marks its key, its source and its slices together/)
    assert.match((await flaw({ ...terms, power: 'admit-member' })) ?? '', /only a mandate for import is scoped to a batch, not one for admit-member/)
    assert.match((await flaw({ ...terms, key: 'ab12' })) ?? '', /64 hex digits, not ab12/)
    assert.match((await flaw({ ...terms, slices: ' , ' })) ?? '', /names the slices it writes/)
    assert.match((await flaw({ ...terms, slices: 'person, ledger' })) ?? '', /the slices the scope has, by their schemas, as \{slices: membership\}, not ledger/)
    assert.match((await flaw({ ...terms, sheet: 'Members' })) ?? '', /not sheet/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('adopting a batch mandate copies its key, source and slices beside it, and its guard refuses a mandate without them', async () => {
  await staged()
  try {
    const policy = await adopt(batch(key), 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    assert.equal(await grants(policy), null)
    const terms = (
      await db.query(
        `SELECT encode(b.key, 'hex') AS key, b.source, b.slices, m.grantee, m.power
         FROM circle.batch b JOIN circle.mandate m ON m.id = b.mandate WHERE m.policy = $1`,
        [policy],
      )
    ).rows
    assert.deepEqual(terms, [{ key, source: 'members.csv', slices: ['person', 'circle'], grantee: 'operations', power: 'import' }])

    // A mandate issued for a batch policy with no batch beside it is refused.
    const bare = await adopt(batch(other), 2)
    await db.query(
      `SELECT circle.issue($1, 'operations', 'ag', NULL, 'import', NULL, NULL, NULL, NULL, NULL, cella.verdict_date(), NULL, cella.base())`,
      [bare],
    )
    assert.match((await grants(bare)) ?? '', /is not scoped to the batch m-2026-030\/2 marks/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the notary opens a batch only under its standing mandate, from its source into its slices, and retires the key', async () => {
  await staged()
  try {
    assert.match((await refusal(key, 'members.csv', ['person'])) ?? '', /no batch mandate standing on 2026-11-27 names import key ab/)
    const policy = await adopt(batch(key), 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])

    assert.match((await refusal(key, 'contacts.csv', ['person'])) ?? '', /granted the batch from members\.csv, not from contacts\.csv/)
    assert.match((await refusal(key, 'members.csv', ['person', 'policy'])) ?? '', /may write person, circle, the slices its mandate names, not policy/)
    assert.match((await refusal(key, 'members.csv', [])) ?? '', /at least one of the slices/)

    const id = await open(key, 'members.csv', ['person'])
    const opened = (
      await db.query(`SELECT i.actor, i.source, i.slices, to_char(i.opened, 'YYYY-MM-DD') AS opened FROM cella.import i WHERE i.id = $1`, [id])
    ).rows
    assert.deepEqual(opened, [{ actor: 'operations', source: 'members.csv', slices: ['person'], opened: '2026-11-27' }])

    // The key is retired: a second batch under it is refused, naming the import that spent it.
    assert.match((await refusal(key, 'members.csv', ['person'])) ?? '', new RegExp(`import key (ab)+ is retired: import ${id} opened its batch`))
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a batch mandate revoked before its batch opens opens none', async () => {
  await staged()
  try {
    const policy = await adopt(batch(key), 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    await db.query(`SELECT policy.end($1, 'm-2026-031', 1)`, [policy])
    await db.query('SELECT circle_policy.mandate_ended($1)', [policy])
    assert.match((await refusal(key, 'members.csv', ['person'])) ?? '', /no batch mandate standing on 2026-11-27 names import key/)
  } finally {
    await db.query('ROLLBACK')
  }
})
