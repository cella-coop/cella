// Person's part of a founding (`person:person:found`), on a database
// holding only the app's core and this feat, its log empty: settled as
// a write of its own, refused by `person.founds`, leaving the log empty
// and enrolling no device; a founder named twice refused, leaving the
// log empty; the founders founded through a wrapping write, as the
// founding's write runs it, signed by the device it enrols for the first
// founder, which the scope's keyring finds; on a log that holds an entry, refused
// by `person.founds` and, run inside another write, by its state, each
// leaving no row; and the founding's entry folded into a scope with no
// person by `person.fold_founders` and replayed by evolve, row for row.
// Run by `cella test slice person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, write, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { found, founding } from '../server/api/index.ts'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, type Logged } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'founded.example'
const [ana, bo] = ['ana@founded.example', 'bo@founded.example']
const anas = fixture(ana, 'laptop')
const bos = fixture(bo, 'phone')
const as: Deps = { db, actor: ana, sign: signer(scope, ana, anas) }
const once = single(found)

// Person's part as the founding writes it: its state and payload run
// inside a wrapping write, an op of the test's own, as
// `membership-motion:scope:found` runs them.
const inside = (input: Parameters<typeof founding>[0]) => {
  const w = founding(input)
  return write(as, { op: 'test:scope:found', request: {}, state: (tx, proof) => w.state(tx, proof, undefined), payload: w.payload })
}

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const count = async (sql: string) => Number((await db.query<{ n: string }>(sql)).rows[0].n)
const head = () => count('SELECT coalesce((SELECT n FROM cella.head), 0) AS n')

// The founders, each with the device their fixture key is.
const founders = async () => [
  { address: ana, name: 'Ana', key: (await anas).key, alg: 'ed25519' as const, label: 'Laptop' },
  { address: bo, name: 'Bo', key: (await bos).key, alg: 'ed25519' as const, label: 'Phone' },
]

// The log's settled entries, as a fold reads them.
const logged = async (): Promise<Logged[]> =>
  (
    await db.query<Logged>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2041-03-01'`)
  await db.query(`SET cella.scope = '${scope}'`)
})

after(async () => {
  await db.end()
})

test('settled as a write of its own, found is refused by its guard on an empty log, and the log stays empty', async () => {
  assert.match(reason(await once({ founders: await founders() }, as)), /^person's part of a founding, the founders and their devices, is never a write of its own/)
  assert.equal(await head(), 0)
  assert.equal(await count('SELECT count(*) AS n FROM person.person'), 0)
  assert.equal(await count('SELECT count(*) AS n FROM person.device'), 0)
})

test('a founder named twice is refused, and the log stays empty', async () => {
  const [a] = await founders()
  assert.match(reason(await inside({ founders: [a, { ...a, key: (await bos).key }] })), /^founders 1 and 2 are one person, named twice/)
  assert.equal(await head(), 0)
  assert.equal(await count('SELECT count(*) AS n FROM person.person'), 0)
})

test('the founders are founded inside the founding\'s write as people with their first devices, signed by a device it enrols', async () => {
  const out = await inside({ founders: await founders() })
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(await head(), 1)
  assert.deepEqual(
    (await db.query(`SELECT address, kind FROM person.person ORDER BY address`)).rows,
    [{ address: ana, kind: 'person' }, { address: bo, kind: 'person' }],
  )
  assert.deepEqual(
    (await db.query(`SELECT encode(key, 'hex') AS key, address, label, to_char(enrolled, 'YYYY-MM-DD') AS enrolled, enrolled_by FROM person.device ORDER BY address`)).rows,
    [
      { key: (await anas).key, address: ana, label: 'Laptop', enrolled: '2041-03-01', enrolled_by: null },
      { key: (await bos).key, address: bo, label: 'Phone', enrolled: '2041-03-01', enrolled_by: null },
    ],
  )
  const [entry] = await logged()
  const names = (entry.payload.founders as { name: unknown; label: unknown }[]).flatMap((f) => [f.name, f.label])
  assert.ok(names.every((v) => typeof (v as { $commit?: unknown }).$commit === 'string'), 'each name and label is logged as its commitment')
})

test('on a log that holds an entry, found is refused by its guard and, inside another write, by its state, each writing no row', async () => {
  const people = () => count('SELECT count(*) AS n FROM person.person')
  const carol = { address: 'carol@founded.example', name: 'Carol', key: 'ca'.repeat(32), alg: 'ed25519' as const, label: 'Desk' }
  // Its own write, its state passed over, as the guard alone judges it.
  const bare = await write(as, { op: 'person:person:found', request: { founders: [] }, state: async () => ({ founders: [] }), payload: () => ({ founders: [] }) })
  assert.match(reason(bare), /^person's part of a founding, the founders and their devices, is never a write of its own/)
  assert.match(reason(await inside({ founders: [carol] })), /^the founders come in with the founding, the log's first entry; the log holds 1 already/)
  assert.equal(await people(), 2)
  assert.equal(await head(), 1)
})

test('the founding\'s entry folds into a scope with no person, and replays by evolve, row for row', async () => {
  const entries = await logged()
  await db.query('BEGIN')
  try {
    await db.query('DELETE FROM person.device')
    await db.query('DELETE FROM person.person')
    await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'person.%'`)
    for (const e of entries) {
      await db.query('SELECT person.fold_founders($1)', [{ ...e, cause: null }])
    }
    // Read as person's part, under its own op and the versions its fold
    // stamps, as the founding hands it its part.
    const state = replay(entries.map((e) => ({ ...e, op: 'person:person:found', v: { entered: 1, enrolled: 2 } })))
    assert.deepEqual([...state.people.keys()].sort(), [ana, bo])
    assert.equal(state.devices.get((await bos).key)?.enrolled_by, null)
    assert.deepEqual(await against(db, state), [])
  } finally {
    await db.query('ROLLBACK')
  }
})
