// Policy's part of a founding (`policy:policy:found`), on a database
// holding only the app's core, its log empty: settled as a write of its
// own, refused by `policy.founds`, leaving the log empty; a policy taking
// what is no default of the founding's form, one taken twice, one out of
// the form's order, one worded otherwise than the default it takes, and a
// root's procedure none of its policies makes refused, leaving the log
// empty; the first policies founded through a wrapping write, as the
// founding's write runs it, each on its action's terms, those kept taking
// their default as it reads, one the founders edited taking none, the
// root's procedure among them; on a log that holds an entry, refused by
// `policy.founds` and, run inside another write, by its state, each
// leaving no row; and the founding's entry folded into a register with
// none by `policy.fold_founded` and replayed by evolve, row for row. Run
// by `cella test slice policy`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { currencies, exponent, single, write, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { found, founding } from '../server/api/index.ts'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, type Entry, type FoundTerms } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'founded.example'
const ana = 'ana@founded.example'
const as: Deps = { db, actor: ana, sign: signer(scope, ana, fixture(ana, 'laptop')) }
const once = single(found)
const exponents = (c: string) => (currencies.includes(c) ? exponent(c) : null)
const terms = { circle: 'ag', form: 'scop-sarl-fr', motion: 'm-2041-001', procedure: 'consent' }
const [consent, majority, adopt] = ['scop-sarl-fr:consent', 'scop-sarl-fr:majority', 'scop-sarl-fr:adopt-policy']

// Policy's part as the founding writes it: its state and payload run
// inside a wrapping write, an op of the test's own, as
// `membership-motion:scope:found` runs them.
const inside = (input: Parameters<typeof founding>[0]) => {
  const w = founding(input)
  return write(as, { op: 'test:scope:found', request: {}, state: (tx, proof) => w.state(tx, proof, undefined), payload: w.payload })
}

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const rows = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows
const head = async () => Number((await rows('SELECT coalesce((SELECT n FROM cella.head), 0) AS n'))[0].n)
const founded = () =>
  rows(`SELECT id, circle, kind, motion, n, to_char(applies, 'YYYY-MM-DD') AS applies, ends, protected, takes FROM policy.policy WHERE motion = 'm-2041-001' ORDER BY n`)

// The action `n` of the founding motion keeping the default `takes`: its
// kind, wordings and protection as its wording in force on the founding
// day reads, taking it.
const kept = async (n: number, takes: string): Promise<FoundTerms> => {
  const [d] = await rows(
    `SELECT kind, legal, friendly, protected FROM policy.offering WHERE id = $1 AND since <= '2041-03-01' ORDER BY since DESC LIMIT 1`,
    [takes],
  )
  return { n, kind: d.kind, legal: d.legal, friendly: d.friendly, protected: d.protected, takes }
}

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
})

after(async () => {
  await db.end()
})

test('settled as a write of its own, found is refused by its guard on an empty log, and the log stays empty', async () => {
  assert.match(reason(await once({ ...terms, defaults: [await kept(1, consent)] }, as)), /^policy's part of a founding, the first policies, is never a write of its own/)
  assert.equal(await head(), 0)
  assert.deepEqual(await founded(), [])
})

test('a policy taking no default of the form, one taken twice, one out of its order, one worded otherwise than its default and a procedure none makes are refused, and the log stays empty', async () => {
  const [c, m, a] = [await kept(1, consent), await kept(2, majority), await kept(4, adopt)]
  assert.match(
    reason(await inside({ ...terms, defaults: [c, { ...m, takes: 'cta-es:consent' }] })),
    /^cta-es:consent is no default of scop-sarl-fr, the form founded, so no first policy takes it\. Take a default of scop-sarl-fr, or take none\./,
  )
  assert.match(reason(await inside({ ...terms, defaults: [c, { ...c, n: 2 }] })), /^policies 1 and 2 both take scop-sarl-fr:consent/)
  assert.match(reason(await inside({ ...terms, defaults: [{ ...m, n: 1 }, { ...c, n: 2 }] })), /^scop-sarl-fr:consent comes before scop-sarl-fr:majority in the order of scop-sarl-fr/)
  assert.match(reason(await inside({ ...terms, defaults: [{ ...c, n: 2 }, m] })), /^policy 2 is adopted by action 2 of m-2041-001, not after 2/)
  assert.match(
    reason(await inside({ ...terms, defaults: [c, { ...m, legal: `${m.legal} Abstentions count against.` }] })),
    /^action 2 of m-2041-001 takes scop-sarl-fr:majority, and does not read as it: a policy takes scop-sarl-fr:majority worded as it reads: one worded otherwise takes no default\. Word and protect it as scop-sarl-fr:majority reads, or take no default\./,
  )
  assert.match(reason(await inside({ ...terms, defaults: [c, { ...a, protected: null }] })), /^action 4 of m-2041-001 takes scop-sarl-fr:adopt-policy, and does not read as it: scop-sarl-fr:adopt-policy is protected by /)
  assert.match(reason(await inside({ ...terms, defaults: [{ ...m, n: 1 }] })), /^the root, ag, decides by consent, which none of the founding's policies makes/)
  assert.match(reason(await inside({ ...terms, defaults: [] })), /^an org is founded with its first policies, and this founding adopts none/)
  assert.match(reason(await inside({ ...terms, form: 'none-xx', defaults: [c] })), /^the founding names none-xx, which no legal form cella offers defaults of/)
  assert.equal(await head(), 0)
  assert.deepEqual(await founded(), [])
})

test('the first policies are founded inside the founding\'s write, each on its action\'s terms, those kept taking their default as it reads, the root\'s procedure among them', async () => {
  const m = await kept(2, majority)
  const edited = { ...m, legal: `${m.legal} Abstentions count against.`, takes: undefined }
  const out = await inside({ ...terms, defaults: [await kept(1, consent), edited, await kept(4, adopt)] })
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(await head(), 1)
  const defaults = await rows(`SELECT id, kind, protected FROM policy.default WHERE id = ANY($1) ORDER BY n`, [[consent, majority, adopt]])
  assert.deepEqual(
    await founded(),
    defaults.map((d, i) => ({ id: `m-2041-001/${[1, 2, 4][i]}`, circle: 'ag', kind: d.kind, motion: 'm-2041-001', n: [1, 2, 4][i], applies: '2041-03-01', ends: null, protected: d.protected, takes: i === 1 ? null : d.id })),
  )
  assert.deepEqual(await rows(`SELECT legal FROM policy.wording WHERE policy = 'm-2041-001/2'`), [{ legal: edited.legal }])
  const standing = await rows(`SELECT id, standing FROM policy.standing('ag', '2041-03-01') WHERE id = ANY($1) ORDER BY id`, [[consent, majority, adopt]])
  assert.deepEqual(standing, [{ id: adopt, standing: 'taken' }, { id: consent, standing: 'taken' }, { id: majority, standing: 'not taken' }])
  const [entry] = await logged()
  const policies = entry.payload.policies as { policy: string; hash: string; takes: string | null }[]
  assert.deepEqual(policies.map((p) => [p.policy, p.takes]), [['m-2041-001/1', consent], ['m-2041-001/2', null], ['m-2041-001/4', adopt]])
  const hashes = await rows(`SELECT id, encode(hash, 'hex') AS hash FROM policy.policy WHERE motion = 'm-2041-001' ORDER BY n`)
  assert.deepEqual(policies.map((p) => p.hash), hashes.map((h) => h.hash))
})

test('on a log that holds an entry, found is refused by its guard and, inside another write, by its state, each writing no row', async () => {
  // Its own write, its state passed over, as the guard alone judges it.
  const bare = await write(as, { op: 'policy:policy:found', request: {}, state: async () => ({}), payload: () => ({}) })
  assert.match(reason(bare), /^policy's part of a founding, the first policies, is never a write of its own/)
  assert.match(reason(await inside({ ...terms, motion: 'm-2041-002', defaults: [await kept(1, consent)] })), /^the first policies come in with the founding, the log's first entry; the log holds 1 already/)
  assert.deepEqual(await rows(`SELECT id FROM policy.policy WHERE motion = 'm-2041-002'`), [])
  assert.equal(await head(), 1)
})

test('the founding\'s entry folds into a register with none, and replays by evolve, row for row', async () => {
  const entries = await logged()
  const held = await founded()
  await db.query('BEGIN')
  try {
    await db.query(`DELETE FROM policy.value WHERE policy LIKE 'm-2041-001/%'`)
    await db.query(`DELETE FROM policy.wording WHERE policy LIKE 'm-2041-001/%'`)
    await db.query(`DELETE FROM policy.policy WHERE motion = 'm-2041-001'`)
    await db.query(`SET LOCAL cella.clock = '2041-03-01'`)
    for (const e of entries) {
      await db.query('SELECT policy.fold_founded($1)', [{ ...e, cause: null }])
    }
    assert.deepEqual(await founded(), held)
    // Read as policy's part, under its own op and the version its fold
    // stamps, as the founding hands it its part.
    const state = replay(entries.map((e) => ({ ...e, op: 'policy:policy:found', v: { registered: 1 } })), () => null, exponents)
    assert.deepEqual([...state.policies.keys()], ['m-2041-001/1', 'm-2041-001/2', 'm-2041-001/4'])
    assert.deepEqual(await against(db, state), [])
  } finally {
    await db.query('ROLLBACK')
  }
})
