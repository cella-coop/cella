// Motion's part of a founding (`motion:motion:found`), on a database
// holding the app's core and this feat, its log empty, the founders
// seated in the root: settled as a write of its own, refused by
// `motion.founds`, leaving the log empty; a founding motion with no
// stance, a stance given twice, one consent does not count and one off
// the roll refused, leaving the log empty; the founding motion founded
// through a wrapping write, as the founding's write runs it, numbered
// the year's first, its roll the founders seated in the root, each
// stance before its cutoff, closed on the founding day and carried by
// consent, the procedure policy it adopted naming the procedure it makes
// and keeping who counted as its electorate; on a log that holds an
// entry, refused by `motion.founds` and, run inside another write, by
// its state, each leaving no row; and
// the founding's entry folded into a scope with no motion by
// `motion.fold_founding` and replayed by evolve, row for row. Run by
// `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, write, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { found, founding } from '../server/api/index.ts'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, type Entry } from '../shared/models/index.ts'
import type { Found } from '../shared/models/motion.ts'

const db = new pg.Client()
const scope = 'founded.example'
const [ana, bo, cy] = ['ana@founded.example', 'bo@founded.example', 'cy@founded.example']
const as: Deps = { db, actor: ana, sign: signer(scope, ana, fixture(ana, 'laptop')) }
const once = single(found)

// Motion's part as the founding writes it: its state and payload run
// inside a wrapping write, an op of the test's own, as
// `membership-motion:scope:found` runs them.
const inside = (input: Found) => {
  const w = founding(input)
  return write(as, { op: 'test:scope:found', request: {}, state: (tx, proof) => w.state(tx, proof, undefined), payload: w.payload })
}

// The procedure the root decides by, the policy the founding motion
// adopts by its first action, as policy's part of the founding adopts it.
const consent = 'By {procedure: consent}, a motion is decided by {method: consent}, with a quorum of {quorum: none}: it passes if no member on its roll objects at its close'

const motion: Found = {
  circle: 'ag',
  proposer: ana,
  title: 'Found Founded and adopt its statutes',
  body: 'The founders adopt the statutes of Founded.',
  procedure: 'consent',
  actions: [{ kind: 'policy', args: { kind: 'procedure', wording: consent } }],
  stances: [
    { member: ana, stance: 'consent' },
    { member: bo, stance: 'consent' },
  ],
}

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const rows = async (sql: string) => (await db.query(sql)).rows
const head = async () => Number((await rows('SELECT coalesce((SELECT n FROM cella.head), 0) AS n'))[0].n)
const motions = () =>
  rows(`SELECT id, circle, author, proposer, title, procedure, to_char(proposed, 'YYYY-MM-DD') AS proposed, to_char(deadline, 'YYYY-MM-DD') AS deadline,
              to_char(closed, 'YYYY-MM-DD') AS closed, cutoff::float8 AS cutoff FROM motion.motion ORDER BY id`)
const votes = () => rows(`SELECT receipt::float8 AS receipt, motion, member, stance, to_char(at, 'YYYY-MM-DD') AS at FROM motion.vote ORDER BY receipt`)
const electorate = async () => (await rows(`SELECT person FROM circle.electorate WHERE policy = 'm-2041-001/1' ORDER BY person`)).map((r) => r.person)
const rolls = () => rows(`SELECT r.motion, r.member, EXISTS (SELECT FROM motion.counted c WHERE c.motion = r.motion AND c.member = r.member) AS counted FROM motion.roll r ORDER BY r.member`)

// The log's settled entries, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (await rows(
    `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
     FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
     WHERE l.settled ORDER BY l.n, i.at`,
  )) as Entry[]

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2041-03-01'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // The founders are people of the scope, Ana signing by her laptop, and
  // Ana and Bo are seated in the root from the founding day, as person's
  // and circle's parts of the founding would make them; Cy is seated
  // nowhere.
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana'), ($2, 'Bo'), ($3, 'Cy')`, [ana, bo, cy])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2041-03-01')`, [
    (await fixture(ana, 'laptop')).key,
    ana,
  ])
  await db.query(`INSERT INTO circle.member (circle, person, since) VALUES ('ag', $1, '2041-03-01'), ('ag', $2, '2041-03-01')`, [ana, bo])
  // The policy the founding motion adopts, kept in the register as
  // policy's part of the founding keeps it, before motion's part runs.
  await db.query(`SELECT policy.adopt('ag', 'procedure', $1, NULL, 'm-2041-001', 1, '2041-03-01', NULL, NULL)`, [consent])
})

after(async () => {
  await db.end()
})

test('settled as a write of its own, found is refused by its guard on an empty log, and the log stays empty', async () => {
  assert.match(reason(await once(motion, as)), /^motion's part of a founding, the founding motion, is never a write of its own/)
  assert.equal(await head(), 0)
  assert.deepEqual(await motions(), [])
})

test('a founding motion with no stance, a stance given twice, one consent does not count and one off the roll are refused, and the log stays empty', async () => {
  assert.match(reason(await inside({ ...motion, stances: [] })), /^a founding motion is decided by its founders, and this one carries no stance/)
  assert.match(reason(await inside({ ...motion, stances: [motion.stances[0], motion.stances[0]] })), /^stances 1 and 2 are one founder's, given twice/)
  assert.match(reason(await inside({ ...motion, stances: [{ member: ana, stance: 'for' }] })), /^stance 1 is for, which consent does not count/)
  assert.match(reason(await inside({ ...motion, procedure: 'unanimity' })), /^the founding motion is decided by unanimity, which is no procedure of the coop's/)
  assert.match(
    reason(await inside({ ...motion, stances: [...motion.stances, { member: cy, stance: 'consent' }] })),
    /^stance 3 is given by no one on the roll of m-2041-001, those consent calls in ag on 2041-03-01/,
  )
  assert.equal(await head(), 0)
  assert.deepEqual(await motions(), [])
  assert.deepEqual(await votes(), [])
})

test('the founding motion is founded inside the founding\'s write, numbered the year\'s first, each founder\'s stance before its cutoff, closed and carried on the founding day', async () => {
  const out = await inside(motion)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(await head(), 1)
  const [m] = await motions()
  assert.deepEqual({ ...m, cutoff: null }, {
    id: 'm-2041-001', circle: 'ag', author: 'ag', proposer: ana, title: motion.title, procedure: 'consent',
    proposed: '2041-03-01', deadline: '2041-03-01', closed: '2041-03-01', cutoff: null,
  })
  const given = await votes()
  assert.deepEqual(given.map((v) => [v.member, v.stance, v.at]), [[ana, 'consent', '2041-03-01'], [bo, 'consent', '2041-03-01']])
  assert.ok(given.every((v) => v.receipt < m.cutoff), 'every stance counts, received before the cutoff')
  assert.deepEqual(await rolls(), [{ motion: 'm-2041-001', member: ana, counted: true }, { motion: 'm-2041-001', member: bo, counted: true }])
  assert.deepEqual(await rows(`SELECT n, kind FROM motion.action WHERE motion = 'm-2041-001'`), [{ n: 1, kind: 'policy' }])
  assert.equal((await rows(`SELECT motion.passes('m-2041-001') AS passes`))[0].passes, true)
  const [entry] = await logged()
  assert.equal(entry.op, 'test:scope:found')
  assert.ok([entry.payload.title, entry.payload.body].every((v) => typeof (v as { $commit?: unknown }).$commit === 'string'), 'its title and text are logged as their commitments')
  assert.deepEqual(entry.payload.policies, [{ policy: 'm-2041-001/1', n: 1 }])
  assert.deepEqual(await rows(`SELECT id, policy FROM motion.procedure WHERE id = 'consent'`), [{ id: 'consent', policy: 'm-2041-001/1' }])
  assert.deepEqual(await electorate(), [ana, bo])
})

test('on a log that holds an entry, found is refused by its guard and, inside another write, by its state, each writing no row', async () => {
  // Its own write, its state passed over, as the guard alone judges it.
  const bare = await write(as, { op: 'motion:motion:found', request: {}, state: async () => ({}), payload: () => ({}) })
  assert.match(reason(bare), /^motion's part of a founding, the founding motion, is never a write of its own/)
  assert.match(reason(await inside(motion)), /^the founding motion comes in with the founding, the log's first entry; the log holds 1 already/)
  assert.equal((await motions()).length, 1)
  assert.equal(await head(), 1)
})

test('the founding\'s entry folds into a scope with no motion, and replays by evolve, row for row', async () => {
  const entries = await logged()
  const [held, given, rolled] = [await motions(), await votes(), await rolls()]
  await db.query('BEGIN')
  try {
    for (const table of ['counted', 'roll', 'vote', 'action', 'motion']) {
      await db.query(`DELETE FROM motion.${table}`)
    }
    // A scope whose built-in consent no policy has named yet, and whose
    // electorates hold no one.
    await db.query(`UPDATE motion.procedure SET policy = NULL WHERE id = 'consent'`)
    await db.query(`DELETE FROM circle.electorate`)
    await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'motion.%'`)
    for (const e of entries) {
      await db.query('SELECT motion.fold_founding($1)', [{ ...e, cause: null }])
    }
    assert.deepEqual((await motions()).map((m) => ({ ...m, title: null })), held.map((m) => ({ ...m, title: null })))
    assert.deepEqual(await votes(), given)
    assert.deepEqual(await rolls(), rolled)
    assert.deepEqual(await rows(`SELECT policy FROM motion.procedure WHERE id = 'consent'`), [{ policy: 'm-2041-001/1' }])
    assert.deepEqual(await electorate(), [ana, bo])
    // Read as motion's part, under its own op and the versions its fold
    // stamps, as the founding hands it its part.
    assert.deepEqual(await against(db, replay(entries.map((e) => ({ ...e, op: 'motion:motion:found', v: { proposed: 1, voted: 1, closed: 1, adopted: 1 } })))), [])
  } finally {
    await db.query('ROLLBACK')
  }
})
