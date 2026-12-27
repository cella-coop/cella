// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by motion's SQL folds
// and replayed by its evolve gives the same motions, actions, stances and
// messages, row for row, each commitment as the fold applies it, a
// motion by a procedure its log adopted among them; evolve refuses a
// motion there, a procedure none makes, a stance on a closed motion, a
// reply to no earlier message of its motion and a close of a closed
// motion, as the folds and triggers refuse them; replay starts from the
// rows the founding carried, and an erasure of a person's `profile` and
// `books` data takes their commitments and redacts what they said, as
// the folds do. Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@evolved.example'
const ana = 'ana@evolved.example'
const hex = (c: string) => ({ $commit: c.repeat(64) })
const legal =
  'By the {label: evolved assembly}\'s procedure, {procedure: evolved}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of those on its roll, by {ballot: open} ballot'

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = camille, date = '2041-02-03'): Entry => ({ n, op, actor, date, payload, v: versions })
const propose = (n: number, motion: string, procedure: string, ballot: string, actions: unknown[] = []) =>
  entry(n, 'motion:motion:propose', { motion, circle: 'ag', author: null, procedure, ballot, deadline: '2041-02-20', title: hex(String(n)), body: hex('a'), actions })
const post = (n: number, motion: string, message: number, member: string, reply: number | null = null) =>
  entry(n, 'motion:message:post', { motion, member, message, reply, body: hex('b'), mentions: [], links: [] }, member, '2041-02-04')
const vote = (n: number, motion: string, receipt: number, member: string, stance: unknown) =>
  entry(n, 'motion:motion:vote', { motion, member, receipt, stance }, member, '2041-02-05')
const close = (n: number, motion: string, cutoff: number) => entry(n, 'motion:motion:close', { motion, closed: '2041-02-10', cutoff }, camille, '2041-02-10')

// The fixture log: a motion by consent carrying a procedure policy, two
// messages, one a reply, an open stance and a committed one, then its
// close; the policy's adoption, which makes the `evolved` procedure, and
// an end that ends none; and a motion by secret ballot by that procedure.
let log: Entry[] = []

// Folds each of motion's entries by its own fold, as `cella.fold_log`
// does, then each entry's erasures.
async function fold(entries: Entry[]) {
  const by: Record<string, string> = {
    'motion:motion:propose': 'motion.fold_propose',
    'motion:message:post': 'motion.fold_post',
    'motion:motion:vote': 'motion.fold_vote',
    'motion:motion:close': 'motion.fold_close',
    'motion:policy:adopt': 'motion.fold_adopt',
    'motion:policy:end': 'motion.fold_end',
  }
  for (const e of entries) {
    if (by[e.op]) {
      await db.query(`SELECT ${by[e.op]}($1)`, [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SET LOCAL cella.clock = '2041-02-10'`)
  await db.query(`INSERT INTO circle.circle (id, name) SELECT 'ag', 'ag' WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = 'ag')`)
  const opened = [
    propose(1, 'm-evolved-1', 'consent', 'open', [{ kind: 'policy', args: { kind: 'procedure', wording: legal } }]),
    post(2, 'm-evolved-1', 102, camille),
    post(3, 'm-evolved-1', 103, ana, 102),
    vote(4, 'm-evolved-1', 104, ana, 'consent'),
    vote(5, 'm-evolved-1', 105, camille, hex('c')),
    close(6, 'm-evolved-1', 106),
  ]
  await fold(opened)
  // What the handler adopted, read and undone, as the entry carries it.
  await db.query('SAVEPOINT made')
  const made = await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'procedure', $1, NULL, 'm-evolved-1', 1, '2041-02-10', NULL, NULL) AS id`, [legal])
  const { rows } = await db.query<{ id: string; hash: string }>(`SELECT id, encode(hash, 'hex') AS hash FROM policy.policy WHERE id = $1`, [made.rows[0].id])
  await db.query('ROLLBACK TO SAVEPOINT made')
  log = [
    ...opened,
    entry(7, 'motion:policy:adopt', { policy: rows[0].id, motion: 'm-evolved-1', n: 1, applies: '2041-02-10', hash: rows[0].hash, mandate: null, revoked: [] }),
    entry(8, 'motion:policy:end', { policy: null, motion: 'm-evolved-1', n: 1, ends: null }),
    propose(9, 'm-evolved-2', 'evolved', 'secret'),
  ]
  await fold(log.slice(opened.length))
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same rows, each commitment as the fold applied it', async () => {
  const state = replay(log)
  assert.deepEqual([...state.motions.keys()].sort(), ['m-evolved-1', 'm-evolved-2'])
  const one = state.motions.get('m-evolved-1')
  assert.deepEqual([one?.author, one?.method, one?.closed, one?.cutoff], ['ag', 'consent', '2041-02-10', 106])
  assert.deepEqual([state.motions.get('m-evolved-2')?.method, state.motions.get('m-evolved-2')?.ballot], ['majority', 'secret'])
  assert.deepEqual([...state.votes.values()].map((v) => v.stance.value), ['consent', 'redacted'])
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses a motion there, a procedure none makes, a stance on a closed motion, a reply to no earlier message and a second close', () => {
  assert.throws(() => replay([...log, propose(10, 'm-evolved-1', 'consent', 'open')]), /entry 10 proposes m-evolved-1, which is already there/)
  assert.throws(() => replay([...log, propose(10, 'm-evolved-3', 'nowhere', 'open')]), /entry 10 proposes m-evolved-3 by nowhere, which is no procedure/)
  assert.throws(() => replay([...log, vote(10, 'm-evolved-1', 110, ana, 'object')]), /entry 10 votes on m-evolved-1, closed on 2041-02-10/)
  assert.throws(() => replay([...log, post(10, 'm-evolved-2', 110, ana, 102)]), /entry 10 replies to message 102, which is no earlier message on m-evolved-2/)
  assert.throws(() => replay([...log, close(10, 'm-evolved-1', 110)]), /entry 10 closes m-evolved-1, closed on 2041-02-10/)
  assert.throws(() => evolve(replay(log), { type: 'closed', n: 11, date: '2041-02-11', p: { motion: 'm-nobody', cutoff: 1 } }), /entry 11 closes m-nobody, which the motions do not hold/)
})

test('replay starts from the rows the founding carried, and an erasure of a person\'s profile and books data takes their commitments, as the folds do', async () => {
  const motion = {
    circle: 'ag', id: 'm-carried', author: 'ag', proposer: ana, title: hex('d'), method: 'majority', procedure: 'majority', ballot: 'open',
    proposed: '2041-01-02', deadline: '2041-03-01', body: hex('e'), closed: null, cutoff: null, template: null,
  }
  const action = { circle: 'ag', motion: 'm-carried', n: 1, kind: 'policy', args: JSON.stringify({ kind: 'procedure', wording: legal }), option: null }
  const stance = { circle: 'ag', receipt: 50, motion: 'm-carried', member: ana, stance: hex('f'), at: '2041-01-03' }
  const message = { circle: 'ag', receipt: 51, motion: 'm-carried', member: camille, reply: null, body: hex('9'), at: '2041-01-03' }
  const carried = {
    tables: [
      { table: 'motion.motion', rows: [motion] },
      { table: 'motion.action', rows: [action] },
      { table: 'motion.vote', rows: [stance] },
      { table: 'motion.message', rows: [message] },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const erasure = entry(4, 'person:person:erase', { erasure: { $erasure: { subject: ana, erased: ['profile', 'books'], restricted: [] } } }, camille)
  const logged = [founding, post(2, 'm-carried', 52, ana, 51), vote(3, 'm-carried', 53, camille, 'for'), erasure]
  const state = replay(logged)
  const m = state.motions.get('m-carried')
  assert.deepEqual([m?.title, m?.body], [
    { value: 'redacted', commitment: null, n: 1, subject: ana },
    { value: 'redacted', commitment: null, n: 1, subject: ana },
  ])
  assert.deepEqual(state.actions.get('m-carried/1')?.args, { kind: 'procedure', wording: legal })
  assert.deepEqual([...state.votes.values()].map((v) => [v.receipt, v.stance.value, v.stance.commitment]), [[50, 'redacted', null], [53, 'for', null]])
  assert.deepEqual([...state.messages.values()].map((g) => [g.receipt, g.body.commitment]), [[51, '9'.repeat(64)], [52, null]])
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each of motion's entries by its own fold, then each entry's
  // erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // commitments.
  await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'motion.%'`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
