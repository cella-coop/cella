// Circle's part of a founding (`circle:circle:found`), on a database
// holding only the app's core and this feat, its log empty: settled as a
// write of its own, refused by `circle.roots`, leaving the log empty; a
// founder named twice and a root with none refused, leaving the log
// empty; the root founded through a wrapping write, as the founding's
// write runs it, the one assembly, each founder seated in it from the
// founding day; on a log that holds an entry, refused by `circle.roots`
// and, run inside another write, by its state, each leaving no row; and
// the founding's entry, its root, seats, member role and tenures, folded
// into a scope with no root by `circle.fold_root` and replayed by
// evolve, row for row. Run by `cella
// test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, write, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { found, founding } from '../server/api/index.ts'
import { replay, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'founded.example'
const [ana, bo] = ['ana@founded.example', 'bo@founded.example']
const as: Deps = { db, actor: ana, sign: signer(scope, ana, fixture(ana, 'laptop')) }
const once = single(found)

// Circle's part as the founding writes it: its state and payload run
// inside a wrapping write, an op of the test's own, as
// `membership-motion:scope:found` runs them.
const inside = (input: Parameters<typeof founding>[0]) => {
  const w = founding(input)
  return write(as, { op: 'test:scope:found', request: {}, state: (tx, proof) => w.state(tx, proof, undefined), payload: w.payload })
}
const root = { circle: 'ag', name: 'Assembly', purpose: 'every member, one vote', procedure: 'consent' }

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const rows = async (sql: string) => (await db.query(sql)).rows
const head = async () => Number((await rows('SELECT coalesce((SELECT n FROM cella.head), 0) AS n'))[0].n)
const circles = () => rows(`SELECT id, name, assembly, purpose, procedure, icon FROM circle.circle WHERE id = 'ag'`)
const members = () => rows(`SELECT id::float8 AS id, circle, person, role, to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until FROM circle.member WHERE circle = 'ag' ORDER BY id`)
const roles = () => rows(`SELECT id, circle, name, duty, holders FROM circle.role WHERE circle = 'ag' ORDER BY id`)
const tenures = () => rows(`SELECT id::float8 AS id, holder, role, circle, held, to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until FROM circle.tenure WHERE circle = 'ag' ORDER BY id`)

// The log's settled entries, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (await rows(
    `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
     FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
     WHERE l.settled ORDER BY l.n, i.at`,
  )) as Entry[]

before(async () => {
  await db.connect()
  // Any device signs for anyone: this database enrols none, which
  // person's part of the founding would.
  await db.query(`SET cella.clock = '2041-03-01'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  // A slice's database holds the root, as a founded scope does: this one
  // is founded here.
  await db.query(`DELETE FROM circle.circle WHERE id = 'ag'`)
})

after(async () => {
  await db.end()
})

test('settled as a write of its own, found is refused by its guard on an empty log, and the log stays empty', async () => {
  assert.match(reason(await once({ ...root, founders: [ana, bo] }, as)), /^circle's part of a founding, the root and its seats, is never a write of its own/)
  assert.equal(await head(), 0)
  assert.deepEqual(await circles(), [])
  assert.deepEqual(await members(), [])
})

test('a founder named twice and a root with no founder are refused, and the log stays empty', async () => {
  assert.match(reason(await inside({ ...root, founders: [ana, ana] })), /^founders 1 and 2 are one person, named twice/)
  assert.match(reason(await inside({ ...root, founders: [] })), /^the root, ag, is founded with its founders seated in it, and this founding names none/)
  assert.equal(await head(), 0)
  assert.deepEqual(await circles(), [])
})

test('the root is founded inside the founding\'s write, the one assembly, each founder seated in it from the founding day', async () => {
  const out = await inside({ ...root, founders: [ana, bo] })

  assert.equal(out.state, 'settled', reason(out))
  assert.equal(await head(), 1)
  assert.deepEqual(await circles(), [{ id: 'ag', name: 'Assembly', assembly: true, purpose: 'every member, one vote', procedure: 'consent', icon: null }])
  const seated = await members()
  assert.deepEqual(seated.map((m) => [m.person, m.role, m.since, m.until]), [[ana, null, '2041-03-01', null], [bo, null, '2041-03-01', null]])
  const [entry] = await logged()
  assert.deepEqual(entry.payload, { root: { ...root, seats: seated.map((m) => ({ seat: m.id, member: m.person })) } })
})

test('on a log that holds an entry, found is refused by its guard and, inside another write, by its state, each writing no row', async () => {
  // Its own write, its state passed over, as the guard alone judges it.
  const bare = await write(as, { op: 'circle:circle:found', request: {}, state: async () => ({}), payload: () => ({}) })
  assert.match(reason(bare), /^circle's part of a founding, the root and its seats, is never a write of its own/)
  assert.match(reason(await inside({ ...root, circle: 'other', founders: [bo] })), /^the root comes in with the founding, the log's first entry; the log holds 1 already/)
  assert.deepEqual(await rows(`SELECT id FROM circle.circle WHERE id = 'other'`), [])
  assert.equal(await head(), 1)
})

test('the founding\'s entry folds into a scope with no root, and replays by evolve, row for row', async () => {
  const entries = await logged()
  const [circle, seated, role, held] = [await circles(), await members(), await roles(), await tenures()]
  assert.deepEqual(role.map((r) => r.id), ['member'])
  assert.deepEqual(held.map((t) => [t.id, t.role]), seated.map((m) => [m.id, 'member']))
  await db.query('BEGIN')
  try {
    await db.query(`DELETE FROM circle.tenure WHERE circle = 'ag'`)
    await db.query(`DELETE FROM circle.role WHERE circle = 'ag'`)
    await db.query(`DELETE FROM circle.member WHERE circle = 'ag'`)
    await db.query(`DELETE FROM circle.circle WHERE id = 'ag'`)
    for (const e of entries) {
      await db.query('SELECT circle.fold_root($1)', [{ ...e, cause: null }])
    }
    assert.deepEqual(await circles(), circle)
    assert.deepEqual(await members(), seated)
    assert.deepEqual(await roles(), role)
    assert.deepEqual(await tenures(), held)
    // Read as circle's part, under its own op and the version its fold
    // stamps, as the founding hands it its part.
    const state = replay(entries.map((e) => ({ ...e, op: 'circle:circle:found', v: { rooted: 1 } })))
    assert.deepEqual([state.circles.get('ag')], circle)
    assert.deepEqual([...state.members.values()].filter((m) => m.circle === 'ag'), seated)
    assert.deepEqual([...state.roles.values()].filter((r) => r.circle === 'ag'), role)
    assert.deepEqual([...state.tenures.values()].filter((t) => t.circle === 'ag'), held)
  } finally {
    await db.query('ROLLBACK')
  }
})
