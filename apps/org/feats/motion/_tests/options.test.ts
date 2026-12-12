// A motion's options (index.md, "Options"), on a database holding the
// app's core and this feat, unseeded, in a transaction rolled back after:
// a motion of three options, one linking a document at a version and one
// attaching a file, folds by its entry and replays by evolve to the same
// rows; evolve refuses an action naming no option in a motion of two, or
// an option the motion lacks, and `motion.offers` refuses what the fold
// lets through; an option added once a stance is given is refused; and a
// motion of one option runs its actions, while one of three runs none.
// Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@options.example'
const hex = (c: string) => ({ $commit: c.repeat(64) })
const pinned = 'cd'.repeat(32)

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = camille, date = '2041-02-03'): Entry => ({ n, op, actor, date, payload, v: versions })
const propose = (n: number, motion: string, options: unknown[], actions: unknown[]) =>
  entry(n, 'motion:motion:propose', {
    motion, circle: 'ag', author: null, procedure: 'consent', ballot: 'open', deadline: '2041-02-20', title: hex(String(n)), body: hex('a'), offered: options, actions,
  })
const option = (c: string, more: Record<string, unknown> = {}) => ({ text: hex(c), link: null, version: null, hash: null, attached: null, actions: [], ...more })
const policy = (n: number) => ({ kind: 'policy', args: { kind: 'rule', wording: `Option {n: ${n}}` } })

// A file attached as the proposal's write attaches it, of class profile
// about its proposer, as blob's `committed` logs it.
const attached = (motion: string) => ({
  blob: 'bl-0901', class: 'profile', subject: camille, type: 'application/pdf', size: 3, name: hex('e'), hash: hex('f'),
  attachment: 'at-0901', record: `motions/${motion}`, circle: 'ag',
})

// The fixture log: a motion of three options, the second linking the
// statutes at a version and the third attaching a file, each with an
// action; and a motion of one option, with an action of its own and one
// of its option.
const log = [
  propose(1, 'm-options-3', [
    option('1', { actions: [1] }),
    option('2', { link: 'documents/statutes', version: 'statutes@2', hash: pinned, actions: [2] }),
    option('3', { attached: attached('m-options-3'), actions: [3] }),
  ], [policy(1), policy(2), policy(3)]),
  propose(2, 'm-options-1', [option('4', { actions: [2] })], [policy(0), policy(1)]),
]

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SET LOCAL cella.clock = '2041-02-10'`)
  await db.query(`INSERT INTO circle.circle (id, name) SELECT 'ag', 'ag' WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = 'ag')`)
  for (const e of log) {
    await db.query('SELECT motion.fold_propose($1)', [{ ...e, cause: null }])
  }
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a motion of three options folds by its entry and replays by evolve to the same rows, its link, version, hash and attachment among them', async () => {
  const state = replay(log)
  assert.deepEqual(
    [...state.options.values()].filter((o) => o.motion === 'm-options-3').map((o) => [o.n, o.link, o.version, o.hash, o.attachment]),
    [[1, null, null, null, null], [2, 'documents/statutes', 'statutes@2', pinned, null], [3, null, null, null, 'at-0901']],
  )
  assert.deepEqual([...state.actions.values()].map((a) => [a.motion, a.n, a.option]), [
    ['m-options-3', 1, 1], ['m-options-3', 2, 2], ['m-options-3', 3, 3], ['m-options-1', 1, null], ['m-options-1', 2, 1],
  ])
  assert.deepEqual(await against(db, state), [])
  const { rows } = await db.query<{ record: string }>(`SELECT record FROM blob.attachment WHERE id = 'at-0901'`)
  assert.deepEqual(rows, [{ record: 'motions/m-options-3' }])
})

test('evolve refuses an action of no option in a motion of two or more, and one of an option the motion lacks', () => {
  assert.throws(
    () => replay([propose(1, 'm-x', [option('1'), option('2')], [policy(0)])]),
    /entry 1 gives action 1 of m-x to no option, and m-x offers 2; name the option each action belongs to/,
  )
  assert.throws(
    () => replay([propose(1, 'm-x', [option('1', { actions: [2] })], [policy(0)])]),
    /entry 1 gives option 1 of m-x action 2, which m-x does not carry/,
  )
  assert.throws(
    () => replay([propose(1, 'm-x', [option('1', { link: 'documents/statutes', version: 'statutes@2', hash: pinned, attached: attached('m-x') })], [])]),
    /entry 1 gives option 1 of m-x both a link and a file; an option links at most one/,
  )
})

test('motion.offers refuses a motion of two options an action of neither, an option count its payload does not name, and a file this write did not attach', async () => {
  await db.query('SAVEPOINT offers')
  await db.query('SELECT motion.fold_propose($1)', [{ ...propose(3, 'm-loose', [option('5'), option('6')], [policy(0)]), cause: null }])
  const said = async (payload: Record<string, unknown>) => (await db.query<{ r: string | null }>('SELECT motion.offers($1) AS r', [payload])).rows[0].r
  assert.equal(await said({ motion: 'm-loose', offered: [{}] }), 'motion m-loose offers 2 options, not the 1 its payload names. Propose it with the options it offers.')
  assert.equal(await said({ motion: 'm-loose', offered: [{}, {}] }), 'action 1 of motion m-loose names no option, and the motion offers 2. Name the option each action belongs to.')
  assert.match(String(await said({ motion: 'm-options-3', offered: [{}, {}, {}] })), /^option 3 of motion m-options-3 names at-0901, which bl-0901 was not uploaded by this write\. Attach its file/)
  assert.equal(await said({ motion: 'm-options-1', offered: [{}] }), null)
  await db.query('ROLLBACK TO SAVEPOINT offers')
})

test('an option added once a stance is given is refused, as an action is', async () => {
  await db.query('SAVEPOINT stance')
  await db.query(`SELECT motion.fold_vote($1)`, [{ ...entry(4, 'motion:motion:vote', { motion: 'm-options-1', member: camille, receipt: 404, stance: 'consent' }), cause: null }])
  await assert.rejects(
    db.query(`INSERT INTO motion.option (motion, n, proposer, text) VALUES ('m-options-1', 2, $1, 'one more')`, [camille]),
    /m-options-1 has stances or is closed: what it decides is fixed/,
  )
  await db.query('ROLLBACK TO SAVEPOINT stance')
})

test('a motion of one option runs its own actions and its option\'s, one of three runs none of its options\'', async () => {
  const { rows } = await db.query<{ motion: string; n: number; runs: boolean; chosen: number | null }>(
    `SELECT a.motion, a.n, a.runs, motion.chosen(a.motion) AS chosen FROM motion.actions a WHERE a.motion LIKE 'm-options-%' ORDER BY a.motion, a.n`,
  )
  assert.deepEqual(rows.map((r) => [r.motion, r.n, r.runs, r.chosen]), [
    ['m-options-1', 1, true, 1], ['m-options-1', 2, true, 1],
    ['m-options-3', 1, false, null], ['m-options-3', 2, false, null], ['m-options-3', 3, false, null],
  ])
})
