// Motion's handlers on a database holding the app's core and this feat,
// each test in a transaction rolled back after: a proposal, a stance, a
// message and a close write the rows evolve leaves; what the load finds
// closed or not yet due, and what the rules refuse, is refused before the
// append; and an append over a motion another write closed since its load
// is refused. The guards are the notary's, which no write here reaches.
// Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db, Deps, Form, Write } from '@cella/org-db'
import { proposing } from '../server/handlers/propose.ts'
import { voting } from '../server/handlers/vote.ts'
import { posting } from '../server/handlers/post.ts'
import { closing } from '../server/handlers/close.ts'
import { postgres } from '../server/drivers/pg/motions.ts'
import type { Open } from '../server/ports/index.ts'
import { slice } from '../server/api/slice.ts'

const db = new pg.Client()
const camille = 'camille@lanterne.example'
const hugo = 'hugo@lanterne.example'

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

// Runs a test in a transaction on `day`, as Camille, rolled back after.
const on = (day: string, run: () => Promise<void>) => async () => {
  await db.query('BEGIN')
  try {
    await db.query(`SELECT set_config('cella.clock', $1, true), set_config('cella.actor', $2, true)`, [day, camille])
    await db.query(`INSERT INTO circle.circle (id, name) SELECT 'ag', 'ag' WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = 'ag')`)
    await run()
  } finally {
    await db.query('ROLLBACK')
  }
}

// A write's load, then its state, on the test's connection, as `write`
// runs them.
const state = async <T, L>(w: Pick<Write<T, L>, 'load' | 'state'>) => w.state(db as unknown as Db, {} as never, w.load ? await w.load(db as unknown as Db) : (undefined as L))

// The port, counting its appends, running `meanwhile` after each load, as
// another write committing between the load and the append would.
const counted = (meanwhile?: () => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    const appended = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => async (...a: A) => {
      seen.appends++
      return f(...a)
    }
    return {
      ...port,
      load: async (motion, reply) => {
        const loaded = await port.load(motion, reply)
        await meanwhile?.()
        return loaded
      },
      propose: appended(port.propose),
      vote: appended(port.vote),
      post: appended(port.post),
      close: appended(port.close),
    }
  }
  return { open, seen }
}

const refused = async (run: Promise<unknown>, says: RegExp) =>
  assert.rejects(run, (e: Error & { code?: string }) => {
    assert.equal(e.code, '09000', e.message)
    assert.match(e.message, says)
    return true
  })

const propose = async (title: string, deadline: string, open: Open = postgres) =>
  (await state(proposing({ circle: 'ag', title, deadline, body: `${title}, as it reads.`, actions: [{ kind: 'end', args: { policy: title } }] }, open))).motion

// A motion proposed on 1 March and due on the 10th, inserted as its fold
// would, since a transaction's verdict date never moves.
const due = async () => {
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline)
     VALUES ('m-2033-900', 'ag', $1, 'Due', 'consent', 'consent', '2033-03-01', '2033-03-10')`,
    [camille],
  )
  return 'm-2033-900'
}

test('a proposal, a stance, a message and a close write the rows evolve leaves', on('2033-03-16', async () => {
  const motion = await propose('Paint the door', '2033-03-30')
  const { rows: made } = await db.query(
    `SELECT circle, author, proposer, title, method, procedure, ballot, to_char(proposed, 'YYYY-MM-DD') AS proposed, to_char(deadline, 'YYYY-MM-DD') AS deadline, body, closed
     FROM motion.motion WHERE id = $1`,
    [motion],
  )
  assert.deepEqual(made[0], {
    circle: 'ag', author: 'ag', proposer: camille, title: 'Paint the door', method: 'consent', procedure: 'consent', ballot: 'open',
    proposed: '2033-03-16', deadline: '2033-03-30', body: 'Paint the door, as it reads.', closed: null,
  })
  assert.deepEqual((await db.query('SELECT n, kind, args FROM motion.action WHERE motion = $1', [motion])).rows, [{ n: 1, kind: 'end', args: { policy: 'Paint the door' } }])

  const { receipt } = await state(voting({ motion, member: camille, stance: 'consent' }, postgres))
  assert.deepEqual((await db.query('SELECT member, stance FROM motion.vote WHERE receipt = $1', [receipt])).rows, [{ member: camille, stance: 'consent' }])

  const posted = await state(posting({ motion, member: camille, reply: null, body: 'Green, @hugo?' }, postgres))
  assert.equal(posted.message, receipt, 'one write, one receipt')
  assert.deepEqual(posted.mentions, ['hugo'])
  assert.deepEqual((await db.query('SELECT body, reply FROM motion.message WHERE receipt = $1', [posted.message])).rows, [{ body: 'Green, @hugo?', reply: null }])

  const ended = await due()
  const closed = await state(closing({ motion: ended }, postgres))
  assert.deepEqual(closed, { motion: ended, closed: '2033-03-16', cutoff: receipt })
  const { rows } = await db.query(`SELECT to_char(closed, 'YYYY-MM-DD') AS closed, cutoff::int AS cutoff FROM motion.motion WHERE id = $1`, [ended])
  assert.deepEqual(rows[0], { closed: '2033-03-16', cutoff: receipt })
}))

test('a close before its deadline, a stance for another, and a stance, a message or a close on a closed motion are refused before the append', on('2033-03-02', async () => {
  const motion = await propose('Mend the roof', '2033-03-16')
  const { open, seen } = counted()
  await refused(state(closing({ motion }, open)), new RegExp(`^motion ${motion} is open until 2033-03-16\\. Close it on 2033-03-16 or after\\.$`))
  await refused(state(voting({ motion, member: hugo, stance: 'consent' }, open)), /^no one votes for another\. Give your own stance\.$/)
  await refused(state(voting({ motion: 'm-2033-999', member: camille, stance: 'consent' }, open)), /^no motion m-2033-999\. Name a motion the coop holds\.$/)
  await refused(state(posting({ motion, member: hugo, reply: null, body: 'As Hugo.' }, open)), /^no one posts as another\. Post as yourself\.$/)
  await refused(state(posting({ motion, member: camille, reply: 999_999, body: 'To nothing.' }, open)), /replies to message 999999, which is no earlier message on/)
  await refused(state(proposing({ circle: 'ag', title: 'Late', deadline: '2033-03-02', body: '', actions: [] }, open)), /^motion m-2033-\d+'s deadline, 2033-03-02, does not come after 2033-03-02, the day it is proposed\. Set a deadline after 2033-03-02\.$/)
  await db.query(`UPDATE motion.motion SET closed = '2033-03-02', cutoff = 1 WHERE id = $1`, [motion])
  await refused(state(voting({ motion, member: camille, stance: 'consent' }, open)), new RegExp(`^${motion} is closed$`))
  await refused(state(posting({ motion, member: camille, reply: null, body: 'Too late.' }, open)), new RegExp(`^${motion} is closed$`))
  await refused(state(closing({ motion }, open)), new RegExp(`^${motion} closed on 2033-03-02$`))
  assert.equal(seen.appends, 0, 'no refused write reached the append')
}))

test('a stance, a message and a close over a motion another write closed since their load are refused', on('2033-03-16', async () => {
  const motion = await due()
  const close = () => db.query(`UPDATE motion.motion SET closed = '2033-03-16', cutoff = 1 WHERE id = $1 AND closed IS NULL`, [motion])
  const stale = new RegExp(`^${motion} moved on since it was read$`)
  const writes: ((open: Open) => Promise<unknown>)[] = [
    (open: Open) => state(voting({ motion, member: camille, stance: 'consent' }, open)),
    (open: Open) => state(posting({ motion, member: camille, reply: null, body: 'Swept.' }, open)),
    (open: Open) => state(closing({ motion }, open)),
  ]
  for (const write of writes) {
    await db.query('SAVEPOINT stale')
    const { open, seen } = counted(close)
    await refused(write(open), stale)
    assert.equal(seen.appends, 1, 'the append was tried, and wrote nothing')
    await db.query('ROLLBACK TO SAVEPOINT stale')
  }
  assert.deepEqual((await db.query('SELECT count(*)::int AS n, (SELECT closed FROM motion.motion WHERE id = $1) AS closed FROM motion.vote WHERE motion = $1', [motion])).rows[0], { n: 0, closed: null })
}))

// A plural call over the transports, REST's `items` or a remote
// function's, asking otherwise than its command's label is refused
// before anything is signed: a stance stands alone, and messages stand
// or fall together, whatever the caller asks.
test('a call asking otherwise than its label declares is refused before it signs', async () => {
  const actions = slice.collections!.motions.actions!
  const form = (fields: Record<string, string>): Form => ({ get: (n) => fields[n] ?? '', all: (n) => (fields[n] ? [fields[n]] : []), file: () => null })
  const deps = { db: db as unknown as Db, actor: camille, sign: () => { throw new Error('nothing is signed') } } as unknown as Deps
  await assert.rejects(actions.vote.call!([{ form: form({ stance: 'consent' }), id: 'm-2027-001' }], deps, true), /declares atomic false, not its caller's choice/)
  await assert.rejects(actions.post.call!([{ form: form({ body: 'Agreed.' }), id: 'm-2027-001' }], deps, false), /declares atomic true, not its caller's choice/)
})
