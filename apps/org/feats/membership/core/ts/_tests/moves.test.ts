// The membership lifecycle's trigger (`membership.moves`), on a database
// holding the app's core, core's person and this one: a status moves
// only along the lifecycle, and each move is made once, a second
// admission, suspension or exclusion refused even on the day of the
// first, as the handlers' writes set it. Run by
// `cella test slice membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { admitting } from '../src/api/index.ts'

const db = new pg.Client()

const refused = async (sql: string, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(db.query(sql), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO person.person (address, name) VALUES ('fabien@x', 'Fabien'), ('gaia@x', 'Gaïa'), ('hana@x', 'Hana')`)
  await db.query(
    `INSERT INTO membership.member (address, status, since, invited, suspended, exited, exit) VALUES
       ('fabien@x', 'suspended', '2024-01-10', '2024-01-01', '2026-11-02', NULL, NULL),
       ('gaia@x', 'exited', '2024-01-10', '2024-01-01', NULL, '2026-11-02', 'excluded'),
       ('hana@x', 'active', cella.verdict_date(), '2024-01-01', NULL, NULL, NULL)`,
  )
})

after(async () => {
  await db.end()
})

test('a status moves only along the lifecycle', async () => {
  await refused(`UPDATE membership.member SET status = 'invited' WHERE address = 'gaia@x'`, /invited/)
})

test('a suspension or an exclusion made again is refused, even on its day', async () => {
  await refused(`UPDATE membership.member SET status = 'suspended', suspended = '2026-11-02', exit = NULL WHERE address = 'fabien@x'`, /suspended/)
  await refused(`UPDATE membership.member SET status = 'exited', exited = '2026-11-02', exit = 'excluded' WHERE address = 'gaia@x'`, /exited/)
})

test('a reinstatement of a member active already, or of one who left, is refused', async () => {
  await refused(`UPDATE membership.member SET status = 'active' WHERE address = 'hana@x'`, /active already/)
  await refused(`UPDATE membership.member SET status = 'active' WHERE address = 'gaia@x'`, /cannot become active/)
})

test('an admission made again is refused, even on its day', async () => {
  await db.query('BEGIN')
  try {
    await assert.rejects(admitting(db, { member: 'hana@x', shares: 2, motion: 'm-1' }), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, /active/)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
})
