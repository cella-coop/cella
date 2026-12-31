// A motion still open past its deadline closes itself, on a database
// holding the app's core and this feat, each test in a transaction rolled
// back after: `motion.due` names it, and no motion not yet due or closed;
// the scope's own write (`Deps.scope` in `@cella/org-db`) closes it with
// no person's write, its entry the scope's and its receipt's device the
// key in office, and the log verifies; a motion closed once is due no
// longer, and a second close of it is refused as closed; and the scope
// makes no call of several items. Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { call, write, type Borrow, type Db, type Deps } from '@cella/org-db'
import { closing } from '../server/handlers/close.ts'
import { postgres } from '../server/drivers/pg/motions.ts'
import { due } from '../server/drivers/pg/motion.ts'

const db = new pg.Client()
const scope = 'lanterne.example'
const camille = 'camille@lanterne.example'

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

// Runs a test in a transaction on `day`, in Lanterne's scope, rolled back
// after.
const on = (day: string, run: () => Promise<void>) => async () => {
  await db.query('BEGIN')
  try {
    await db.query(`SELECT set_config('cella.clock', $1, true), set_config('cella.scope', $2, true)`, [day, scope])
    await db.query(`INSERT INTO circle.circle (id, name) SELECT 'ag', 'ag' WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = 'ag')`)
    await run()
  } finally {
    await db.query('ROLLBACK')
  }
}

// Motions proposed on 1 March, inserted as their fold would: one due on
// the 10th, one on the 20th, and one due on the 10th that closed then.
const motions = async () => {
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline, closed, cutoff)
     VALUES ('m-2033-901', 'ag', $1, 'Due', 'consent', 'consent', '2033-03-01', '2033-03-10', NULL, NULL),
            ('m-2033-902', 'ag', $1, 'Later', 'consent', 'consent', '2033-03-01', '2033-03-20', NULL, NULL),
            ('m-2033-903', 'ag', $1, 'Closed', 'consent', 'consent', '2033-03-01', '2033-03-10', '2033-03-10', 1)`,
    [camille],
  )
}

// A write's transaction in a savepoint of the test's, so the test's
// rollback takes it with it.
const saved: Borrow = async (fn) => {
  await db.query('SAVEPOINT w')
  try {
    const value = await fn(db as unknown as Db)
    await db.query('RELEASE SAVEPOINT w')
    return value
  } catch (e) {
    await db.query('ROLLBACK TO SAVEPOINT w')
    throw e
  }
}

// The scope's own write, signed by the notary alone.
const asScope: Deps = {
  db: db as unknown as Db,
  borrow: saved,
  actor: scope,
  sign: async () => {
    throw new Error('the scope signs by the notary alone')
  },
  scope: true,
}

test('a motion still open past its deadline is due, and one not yet due or closed is not', on('2033-03-16', async () => {
  await motions()
  assert.deepEqual(await due(db as unknown as Db), ['m-2033-901'])
}))

test('the scope closes a motion due, with no person\'s write, its entry the scope\'s, and it is due no longer', on('2033-03-16', async () => {
  await motions()
  const out = await write(asScope, closing({ motion: 'm-2033-901' }, postgres))
  assert.equal(out.state, 'settled', out.state === 'refused' ? out.reason : '')
  const entry = out.state === 'settled' ? out.entry : 0
  const { rows } = await db.query(
    `SELECT l.actor, r.device = cella.notary_key() AS by_key, to_char(m.closed, 'YYYY-MM-DD') AS closed
     FROM cella.log l JOIN cella.receipt r ON r.n = l.receipt JOIN motion.motion m ON m.id = 'm-2033-901'
     WHERE l.n = $1`,
    [entry],
  )
  assert.deepEqual(rows[0], { actor: scope, by_key: true, closed: '2033-03-16' })
  assert.equal((await db.query('SELECT cella.verify_log() AS ok')).rows[0].ok, true)
  assert.deepEqual(await due(db as unknown as Db), [])
}))

test('a motion closed once is not closed again: the second close is refused as closed', on('2033-03-16', async () => {
  await motions()
  assert.equal((await write(asScope, closing({ motion: 'm-2033-901' }, postgres))).state, 'settled')
  // A second close, by the scope or a member, finds it closed as its
  // state loads it, before anything is written; a transaction holds one
  // write, so its state is run here alone.
  await assert.rejects(closing({ motion: 'm-2033-901' }, postgres).state(db as unknown as Db, {} as never, undefined), (e: Error & { code?: string }) => {
    assert.equal(e.code, '09000', e.message)
    assert.match(e.message, /m-2033-901 closed on 2033-03-16/)
    return true
  })
}))

test('the scope makes no call of several items', on('2033-03-16', async () => {
  await motions()
  const op = 'motion:motion:close'
  await assert.rejects(call(asScope, op, false, [closing({ motion: 'm-2033-901' }, postgres), closing({ motion: 'm-2033-902' }, postgres)]), /the scope signs one write at a time/)
}))
