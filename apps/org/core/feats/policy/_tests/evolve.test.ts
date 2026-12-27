// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding only the app's core, in a transaction rolled back
// after: policies adopted, replaced and ended by `policy.adopt` and
// `policy.end`, as the motion feat's folds run them, and their entries
// replayed by evolve give the same policies, wordings and values, row for
// row, a protected policy's replacement, a default taken, and an amount,
// a share, a day, a number, a role and text among the values; evolve
// refuses what `policy.adopt` and `policy.end` refuse; and replay starts
// from the policies, wordings and values the founding carried. Run by
// `cella test slice policy`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { currencies, exponent } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import { marked, replay, versions, type Carries, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const circle = 'evolved-ag'
const exponents = (c: string) => (currencies.includes(c) ? exponent(c) : null)

// What a passed motion's adoption and end hand the register, as the
// shell reads them: the terms of the action, kept here beside its entry.
const terms = new Map<string, Record<string, unknown>>()
const carries: Carries = (e) => {
  if (e.op === 'motion:policy:adopt') {
    return { adopts: { ...terms.get(String(e.payload.policy)), ...e.payload } }
  }
  return e.op === 'motion:policy:end' ? { ends: e.payload } : null
}

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'camille@evolved.example', date, payload, v: versions })

// A rule marking an amount, a share, a day, a number and a role; a
// protected procedure; a mandate taking the SCOP SARL's first default.
const rule =
  'A member subscribes at least {minimum: 3 000 € | more is stricter}, or {floor: 5 000 XYZ}, holds {share: 20,5 % | more is stricter} of the capital by {deadline: 1 March 2041 | less is stricter} or {start: 2041-02-03 | less is stricter}, with {seats: 007 | more is stricter} seats, paid by the {payer_role: treasurer}'
const procedure = 'By the {label: evolved assembly}\'s procedure, {procedure: evolved}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast'
const stricter = 'By the {label: evolved assembly}\'s procedure, {procedure: evolved}, a motion is decided by a {method: majority} of {share: 3/4} of the votes cast'

// Every write here is on one verdict date, which a transaction fixes at
// its first: the entries' day, a replacement applying later.
const day = '2041-02-03'

// Adopts a policy by `policy.adopt`, as the motion feat's fold does, and
// the entry that carries it.
async function adopt(n: number, t: Record<string, unknown>): Promise<Entry> {
  const { id } = await one<{ id: string }>(
    'SELECT policy.adopt($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) AS id',
    [t.circle, t.kind, t.legal, t.friendly ?? null, t.motion, t.n, t.applies, t.until ?? null, t.replaces ?? null, t.protected ?? null, t.takes ?? null],
  )
  const { hash } = await one<{ hash: string }>(`SELECT encode(hash, 'hex') AS hash FROM policy.policy WHERE id = $1`, [id])
  terms.set(id, t)
  return entry(n, 'motion:policy:adopt', day, { policy: id, motion: t.motion, n: t.n, applies: t.applies, hash, mandate: null, revoked: [] })
}

// Ends a policy by `policy.end`, by the action named, and the entry that
// carries it.
async function end(n: number, policy: string, motion: string, k: number): Promise<Entry> {
  const { ends } = await one<{ ends: string }>(`SELECT to_char(policy.end($1, $2, $3), 'YYYY-MM-DD') AS ends`, [policy, motion, k])
  return entry(n, 'motion:policy:end', day, { policy, motion, n: k, ends })
}

let founding: Entry
let log: Entry[] = []

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SET LOCAL cella.clock = '${day}'`)
  founding = { ...entry(1, 'membership-motion:scope:found', '2041-02-01', { carried: await one<{ c: unknown }>('SELECT cella.carry() AS c').then((r) => r.c) }), v: {} }
  const taken = await one<{ id: string; kind: string; legal: string; friendly: string | null; protected: string | null }>(
    `SELECT id, kind, legal, friendly, protected FROM policy.default WHERE form = 'scop-sarl-fr' ORDER BY n LIMIT 1`,
  )
  log = [
    await adopt(2, { circle, kind: 'rule', legal: rule, friendly: '  Three thousand euros at least.  ', motion: 'm-evolved-1', n: 1, applies: '2041-02-03' }),
    await adopt(3, { circle, kind: 'procedure', legal: procedure, motion: 'm-evolved-1', n: 2, applies: '2041-02-10', until: '2041-12-31', protected: 'unanimity' }),
    await adopt(4, { circle, kind: taken.kind, legal: taken.legal, friendly: taken.friendly, motion: 'm-evolved-1', n: 3, applies: '2041-02-03', protected: taken.protected, takes: taken.id }),
    entry(5, 'task:task:create', '2041-02-04', { task: 't-1009', title: 'Not a policy' }),
    await adopt(6, { circle, kind: 'procedure', legal: stricter, motion: 'm-evolved-2', n: 1, applies: '2041-03-01', replaces: 'm-evolved-1/2', protected: 'unanimity' }),
    await end(7, 'm-evolved-1/1', 'm-evolved-2', 2),
    entry(8, 'motion:policy:end', '2041-03-02', { policy: '', motion: 'm-evolved-2', n: 3, ends: '' }),
  ]
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log adopted, replaced and ended by policy.adopt and policy.end and replayed by evolve gives the same register, row for row', async () => {
  const state = replay([founding, ...log], carries, exponents)
  const mine = (id: string) => state.policies.get(id)
  assert.deepEqual([mine('m-evolved-1/1')?.ends, mine('m-evolved-1/1')?.ended_by], ['2041-02-03', 'm-evolved-2/2'])
  assert.deepEqual([mine('m-evolved-1/2')?.ends, mine('m-evolved-2/1')?.replaces, mine('m-evolved-2/1')?.protected], ['2041-03-01', 'm-evolved-1/2', 'unanimity'])
  assert.equal(state.wordings.get('m-evolved-1/1')?.friendly, 'Three thousand euros at least.')
  assert.deepEqual(
    [...state.values.values()].filter((v) => v.policy === 'm-evolved-1/1').map((v) => [v.name, v.type, v.value, v.currency, v.stricter]),
    [
      ['minimum', 'amount', '300000', 'EUR', 'more'],
      ['floor', 'text', '"5 000 XYZ"', null, null],
      ['share', 'share', '20.5', null, 'more'],
      ['deadline', 'day', '"2041-03-01"', null, 'less'],
      ['start', 'day', '"2041-02-03"', null, 'less'],
      ['seats', 'number', '7', null, 'more'],
      ['payer_role', 'role', '"treasurer"', null, null],
    ],
  )
  assert.deepEqual(await against(db, state), [])
})

test('replay starts from the policies, wordings and values the founding carried', async () => {
  const carried = { ...entry(1, 'membership-motion:scope:found', '2041-03-02', { carried: await one<{ c: unknown }>('SELECT cella.carry() AS c').then((r) => r.c) }), v: {} }
  const state = replay([carried], carries, exponents)
  assert.ok(state.policies.has('m-evolved-2/1'))
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses what policy.adopt and policy.end refuse', () => {
  const again = (n: number, date: string, policy: string, t: Record<string, unknown>) => {
    terms.set(policy, t)
    return entry(n, 'motion:policy:adopt', date, { policy, motion: t.motion, n: t.n, applies: t.applies, hash: '00' })
  }
  const run = (...more: Entry[]) => replay([founding, ...log, ...more], carries, exponents)
  assert.throws(() => run(entry(9, 'motion:policy:adopt', '2041-03-03', { ...log[0].payload })), /entry 9 adopts m-evolved-1\/1, which is adopted already/)
  assert.throws(
    () => run(again(9, '2041-03-03', 'm-evolved-3/1', { circle, kind: 'rule', legal: 'No {x: 1 | more is stricter}', motion: 'm-evolved-3', n: 1, applies: '2041-03-03', until: '2041-03-03' })),
    /entry 9 adopts m-evolved-3\/1 ending on 2041-03-03, not after 2041-03-03/,
  )
  assert.throws(
    () => run(again(9, '2041-03-03', 'm-evolved-3/2', { circle, kind: 'rule', legal: rule, motion: 'm-evolved-3', n: 2, applies: '2041-03-03', replaces: 'm-evolved-1/1' })),
    /entry 9 adopts m-evolved-3\/2, which replaces no rule of evolved-ag in force on 2041-03-03/,
  )
  assert.throws(
    () => run(again(9, '2041-03-03', 'm-evolved-3/3', { circle, kind: 'mandate', legal: rule, motion: 'm-evolved-3', n: 3, applies: '2041-03-03', replaces: 'm-evolved-2/1' })),
    /entry 9 adopts m-evolved-3\/3, which replaces no mandate of evolved-ag in force on 2041-03-03/,
  )
  assert.throws(() => run(entry(9, 'motion:policy:end', '2041-03-03', { policy: 'm-evolved-1/1', motion: 'm-evolved-3', n: 4, ends: '2041-03-03' })), /entry 9 ends m-evolved-1\/1, which is no policy in force on 2041-03-03/)
  assert.throws(() => run(entry(9, 'motion:policy:end', '2041-03-03', { policy: 'm-evolved-9/9', motion: 'm-evolved-3', n: 4, ends: '2041-03-03' })), /entry 9 ends m-evolved-9\/9, which is no policy in force/)
})

test('a value is typed as policy.typed types it', async () => {
  const legal = '{a: 12,50 €} {b: 1 234 EUR} {c: 5 ISK} {d: 31 december 2041} {e: -0,0} {f: 0.10 %} {g_power: approve} {particulars_siren: 123 456 789} {h: plain words}'
  const want = (await db.query<{ name: string; type: string; value: string; currency: string | null }>(
    `SELECT m.name, t.type, t.value::text AS value, t.currency::text AS currency FROM policy.marks($1) m, policy.typed(m.name, m.literal) t ORDER BY m.n`,
    [legal],
  )).rows
  assert.deepEqual(marked('p', legal, exponents).map((v) => ({ name: v.name, type: v.type, value: v.value, currency: v.currency })), want)
})
