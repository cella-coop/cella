// A motion's close the scope signs itself, the one write no person signs,
// on a database holding the app's core and this feat, each test in a
// transaction rolled back after: `cella.begin_as_scope` opens it, the
// close's own state closes the motion and counts its roll, and
// `cella.submit` settles it as the scope's, its receipt's device the key
// in office, every guard on the close holding it by the motion's terms,
// a seat by `motion.sits` and a power by core's guard, and the log
// verifying; a close the scope signs on a motion not yet due is refused
// by the guards; and the scope signs no other op of this feat. Run by
// `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db, Write } from '@cella/org-db'
import { closing } from '../server/handlers/close.ts'
import { postgres } from '../server/drivers/pg/motions.ts'

const db = new pg.Client()
const scope = 'lanterne.example'
const camille = 'camille@lanterne.example'
const close = 'motion:motion:close'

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

// A motion proposed on 1 March and due on the 10th, inserted as its fold
// would, since a transaction's verdict date never moves.
const due = async () => {
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline)
     VALUES ('m-2033-901', 'ag', $1, 'Due', 'consent', 'consent', '2033-03-01', '2033-03-10')`,
    [camille],
  )
  return 'm-2033-901'
}

// The scope's own write: begun by the notary's signature as the scope,
// its state, then its verdict, as `write` runs a member's.
const asScope = async <T>(w: Write<T>, state: (tx: Db) => Promise<T>) => {
  await db.query(`SELECT set_config('cella.actor', $1, true)`, [scope])
  const { rows } = await db.query<{ envelope: unknown }>('SELECT cella.begin_as_scope($1, $2) AS envelope', [w.op, w.request])
  const value = await state(db as unknown as Db)
  const { rows: settled } = await db.query<{ verdict: string }>('SELECT verdict FROM cella.submit($1, $2, $3, $4)', [w.op, w.payload(value), scope, rows[0].envelope])
  return Number(settled[0].verdict)
}

const refused = async (run: Promise<unknown>, says: RegExp) =>
  assert.rejects(run, (e: Error & { code?: string }) => {
    assert.equal(e.code, '09000', e.message)
    assert.match(e.message, says)
    return true
  })

test('the scope closes a motion past its deadline, signed by its key in office, with no person\'s write', on('2033-03-16', async () => {
  const motion = await due()
  const w = closing({ motion }, postgres)
  const entry = await asScope(w, (tx) => w.state(tx, {} as never, undefined))
  const { rows } = await db.query(
    `SELECT l.actor, r.actor AS signer, r.device = cella.notary_key() AS by_key, r.alg, to_char(m.closed, 'YYYY-MM-DD') AS closed
     FROM cella.log l JOIN cella.receipt r ON r.n = l.receipt JOIN motion.motion m ON m.id = $2
     WHERE l.n = $1`,
    [entry, motion],
  )
  assert.deepEqual(rows[0], { actor: scope, signer: scope, by_key: true, alg: 'ed25519', closed: '2033-03-16' })
  assert.equal((await db.query('SELECT cella.verify_log() AS ok')).rows[0].ok, true)
}))

test('a close the scope signs on a motion not yet due is refused by the guards, and takes no verdict', on('2033-03-05', async () => {
  const motion = await due()
  const head = async () => Number((await db.query('SELECT coalesce((SELECT n FROM cella.head), 0) AS n')).rows[0].n)
  const before = await head()
  const w = closing({ motion }, postgres)
  // Its state written as the handler would never write it, so the guards
  // alone judge the close.
  const early = async () => {
    await db.query(`UPDATE motion.motion SET closed = cella.verdict_date(), cutoff = cella.receipt() WHERE id = $1`, [motion])
    return { motion, closed: '2033-03-05', cutoff: 0 }
  }
  await db.query('SAVEPOINT early')
  await refused(asScope(w, early), /is open until 2033-03-10|holds no seat in ag/)
  await db.query('ROLLBACK TO SAVEPOINT early')
  assert.equal(await head(), before)
}))

test('the scope signs no other op of this feat', on('2033-03-16', async () => {
  for (const op of ['motion:motion:propose', 'motion:motion:vote', 'motion:policy:adopt']) {
    await db.query('SAVEPOINT other')
    await refused(db.query('SELECT cella.begin_as_scope($1, $2)', [op, {}]), new RegExp(`^${op} is no action the scope signs`))
    await db.query('ROLLBACK TO SAVEPOINT other')
  }
  assert.deepEqual((await db.query(`SELECT op FROM cella.scope_acts WHERE owner = 'motion'`)).rows, [{ op: close }])
}))
