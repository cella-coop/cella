// What a mandate's page offers to change or revoke, on a database holding
// the app's core and this feat: the circle whose Settings lists the
// mandate is read from its grantee as the mandate holds it, so a mandate
// granted to the members of Web is revised as Web's page lists it, and
// one granted to the members of every circle as the assembly's does,
// never falling back to the assembly for a circle's members. Run by
// `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { revising } from '../server/drivers/pg/proposing.ts'

const db = new pg.Client()
const ids: Record<string, string> = {}

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web') ON CONFLICT DO NOTHING`)
  for (const [key, grantee, power, policy] of [
    ['web', 'members:web', 'log-time', 'm-2099-930/1'],
    ['every', 'members:*', 'discuss', 'm-2099-931/1'],
  ]) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ($1, circle.assembly(), $2, $3, '2026-01-01') RETURNING id::text`,
      [grantee, power, policy],
    )
    ids[key] = rows[0].id
  }
})

after(async () => {
  await db.end()
})

test('a mandate granted to the members of Web is revised and revoked as Web\'s page lists it', async () => {
  const r = await revising(db, ids.web)
  assert.ok(r, 'the page offers to change and revoke it')
  assert.equal(r.circle, 'web')
  assert.equal(r.held.policy, 'm-2099-930/1')
  assert.equal(r.held.grantee, 'members:web')
})

test('a mandate granted to the members of every circle is revised as the assembly\'s page lists it', async () => {
  const r = await revising(db, ids.every)
  assert.ok(r, 'the page offers to change and revoke it')
  assert.equal(r.circle, (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id)
  assert.equal(r.held.policy, 'm-2099-931/1')
  assert.equal(r.held.grantee, 'members:every')
})
