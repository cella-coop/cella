// Each person's path reads the workers and the members through
// employment's and membership's published queries, on a database holding
// the app's core, the member and worker feats and this graft: a worker
// reads their own path and no colleague's, and one who holds no circle
// and is no worker reads no one's. The slice's other tests share the
// database, so this one keeps to a worker of its own.
// Run by `cella test slice employment-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const rhea = 'rhea@reads.example'

// The people whose path `actor` reads, and their stage, on the app's role.
async function path(actor: string) {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    const { rows } = await db.query<{ address: string; stage: string }>('SELECT address, stage FROM employment_membership.path ORDER BY address')
    return rows.map((r) => [r.address, r.stage])
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Rhéa Morel') ON CONFLICT DO NOTHING)
     INSERT INTO employment.worker (address, name, job, contract, start, until, minutes, hired)
     VALUES ($1, 'Rhéa Morel', 'bookkeeper', 'permanent', '2026-02-02', NULL, 2100, '2026-02-02')`,
    [rhea],
  )
})

after(async () => {
  await db.end()
})

test('a path reads each worker and member as its reader: Rhéa her own and no colleague\'s, one in no circle no one\'s', async () => {
  const whole = (await db.query<{ stage: string }>('SELECT stage FROM employment_membership.path WHERE address = $1', [rhea])).rows
  assert.deepEqual(whole, [{ stage: 'employee' }], 'read whole, Rhéa is an employee')
  assert.deepEqual(await path(rhea), [[rhea, 'employee']], 'Rhéa reads her own path, and no colleague\'s')
  assert.deepEqual(await path('nobody@reads.example'), [], 'one who is no worker and holds no circle reads no one\'s')
})
