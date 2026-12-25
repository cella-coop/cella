// Membership's part of a founding (`membership:member:found`), on a
// database holding the app's core and this feat, its log empty: settled
// as a write of its own, refused by `membership.founds`, leaving the log
// empty; a founder named twice and one holding no share refused, leaving
// the log empty; the founders' memberships founded through a wrapping
// write, as the founding's write runs it, each active,
// invited and a member since the founding day with the shares it names;
// on a log that holds an entry, refused by `membership.founds` and, run
// inside another write, by its state, each leaving no row; and the
// founding's entry folded into a scope with no membership by
// `membership.fold_founders` and replayed by evolve, row for row. Run by
// `cella test slice membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, write, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { foundMember, founding } from '../server/api/index.ts'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'founded.example'
const [ana, bo, cy] = ['ana@founded.example', 'bo@founded.example', 'cy@founded.example']
const as: Deps = { db, actor: ana, sign: signer(scope, ana, fixture(ana, 'laptop')) }
const once = single(foundMember)

// Membership's part as the founding writes it: its state and payload run
// inside a wrapping write, an op of the test's own, as
// `membership-motion:scope:found` runs them.
const inside = (input: Parameters<typeof founding>[0]) => {
  const w = founding(input)
  return write(as, { op: 'test:scope:found', request: {}, state: (tx, proof) => w.state(tx, proof, undefined), payload: w.payload })
}

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const rows = async (sql: string) => (await db.query(sql)).rows
const head = async () => Number((await rows('SELECT coalesce((SELECT n FROM cella.head), 0) AS n'))[0].n)
const members = () =>
  rows(`SELECT address, status, to_char(since, 'YYYY-MM-DD') AS since, shares, to_char(invited, 'YYYY-MM-DD') AS invited FROM membership.member ORDER BY address`)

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
  // The founders are people of the scope, Ana signing by her laptop, as
  // person's part of the founding would bring them in.
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana'), ($2, 'Bo'), ($3, 'Cy')`, [ana, bo, cy])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2041-03-01')`, [
    (await fixture(ana, 'laptop')).key,
    ana,
  ])
})

after(async () => {
  await db.end()
})

test('settled as a write of its own, found is refused by its guard on an empty log, and the log stays empty', async () => {
  assert.match(reason(await once({ founders: [{ member: ana, shares: 1 }] }, as)), /^membership's part of a founding, the founders' memberships, is never a write of its own/)
  assert.equal(await head(), 0)
  assert.deepEqual(await members(), [])
})

test('a founder named twice and one holding no share are refused, and the log stays empty', async () => {
  assert.match(reason(await inside({ founders: [{ member: ana, shares: 1 }, { member: ana, shares: 2 }] })), /^founders 1 and 2 are one member, named twice/)
  assert.match(reason(await inside({ founders: [{ member: ana, shares: 1 }, { member: bo, shares: 0 }] })), /^founder 2 holds 0 shares, and a member holds at least one/)
  assert.match(reason(await inside({ founders: [] })), /^an org is founded by its founders, and this founding names none/)
  assert.equal(await head(), 0)
  assert.deepEqual(await members(), [])
})

test('the founders are founded inside the founding\'s write as members since the founding day, each with the shares it names', async () => {
  const out = await inside({ founders: [{ member: ana, shares: 1 }, { member: bo, shares: 3 }] })
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(await head(), 1)
  assert.deepEqual(await members(), [
    { address: ana, status: 'active', since: '2041-03-01', shares: 1, invited: '2041-03-01' },
    { address: bo, status: 'active', since: '2041-03-01', shares: 3, invited: '2041-03-01' },
  ])
  const [entry] = await logged()
  assert.deepEqual(entry.payload, { founders: [{ member: ana, shares: 1 }, { member: bo, shares: 3 }] })
})

test('on a log that holds an entry, found is refused by its guard and, inside another write, by its state, each writing no row', async () => {
  // Its own write, its state passed over, as the guard alone judges it.
  const bare = await write(as, { op: 'membership:member:found', request: { founders: [] }, state: async () => ({ founders: [] }), payload: () => ({ founders: [] }) })
  assert.match(reason(bare), /^membership's part of a founding, the founders' memberships, is never a write of its own/)
  assert.match(reason(await inside({ founders: [{ member: cy, shares: 1 }] })), /^the founders' memberships come in with the founding, the log's first entry; the log holds 1 already/)
  assert.deepEqual(await rows(`SELECT address FROM membership.member WHERE address = '${cy}'`), [])
  assert.equal(await head(), 1)
})

test('the founding\'s entry folds into a scope with no membership, and replays by evolve, row for row', async () => {
  const entries = await logged()
  const founded = await members()
  await db.query('BEGIN')
  try {
    await db.query('DELETE FROM membership.member')
    for (const e of entries) {
      await db.query('SELECT membership.fold_founders($1)', [{ ...e, cause: null }])
    }
    assert.deepEqual(await members(), founded)
    // Read as membership's part, under its own op and the versions its
    // fold stamps, as the founding hands it its part.
    const state = replay(entries.map((e) => ({ ...e, op: 'membership:member:found', v: { invited: 1, admitted: 1 } })))
    assert.deepEqual([...state.keys()].sort(), [ana, bo])
    assert.deepEqual(await against(db, state), [])
  } finally {
    await db.query('ROLLBACK')
  }
})
