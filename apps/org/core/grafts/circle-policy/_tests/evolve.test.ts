// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding only the app's core, in a transaction rolled back
// after: a log of adoptions and an end, each policy adopted into the
// register as the motion feat's fold adopts it, folded by circle-policy's
// SQL folds and replayed by its evolve, makes the same mandates and
// copies, row for row: a mandate policy's mandate, a publication's copy,
// a mandate policy replacing the first, revoking its mandate the day it
// applies, and its end revoking its own; evolve refuses a policy granted
// twice and an end naming a mandate its policy did not grant; replay
// starts from the mandates and copies the founding carried. Run by
// `cella test slice circle-policy`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { marks, replay, versions, type Entry, type Terms } from '../shared/models/index.ts'

const db = new pg.Client()
const sofia = 'sofia@evolved.example'

const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sofia, date, payload, v: versions })

// Each policy the fixture log adopts: the motion's action that carries
// it, its kind, wording, day and the policy it replaces.
const adopted: { motion: string; kind: string; wording: string; applies: string; replaces: string | null }[] = [
  { motion: 'mo-9301', kind: 'mandate', wording: 'The {role: finance} role holds {power: pay-supplier}, up to {limit: 3 000 €} a write', applies: '2026-11-21', replaces: null },
  { motion: 'mo-9302', kind: 'rule', wording: 'The coop publishes its {publish: circles, roles} to everyone signed in', applies: '2026-11-21', replaces: null },
  { motion: 'mo-9303', kind: 'mandate', wording: 'The {role: finance} role holds {power: pay-supplier}, up to {limit: 5 000 €} a write', applies: '2026-12-01', replaces: 'mo-9301/1' },
]

// The terms the shell hands a replay, from each motion's action.
const termed = (motion: string, n: number): Terms | null => {
  const a = adopted.find((x) => x.motion === motion && n === 1)
  return a ? { circle: 'ag', kind: a.kind, marks: marks(a.wording), until: null, replaces: a.replaces } : null
}

// Adopts each policy into the register as the motion feat's fold does,
// and ends it on the day its entry says, as `policy.end` does on the
// verdict date; then folds the entry by circle-policy's own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const p = e.payload
    if (e.op === 'motion:policy:adopt') {
      const a = adopted.find((x) => x.motion === p.motion)!
      await db.query(`SELECT policy.adopt('ag', $1, $2, NULL, $3, 1, $4::date, NULL, $5)`, [a.kind, a.wording, a.motion, a.applies, a.replaces])
      await db.query('SELECT circle_policy.fold_granting($1)', [{ ...e, cause: null }])
    } else if (e.op === 'motion:policy:end') {
      await db.query(`UPDATE policy.policy SET ends = $2::date, ended_by = 'mo-9304/1' WHERE id = $1`, [p.policy, p.ends])
      await db.query('SELECT circle_policy.fold_revoking($1)', [{ ...e, cause: null }])
    }
  }
}

// The fixture log, its mandates' ids past every one the database holds.
async function logged(): Promise<Entry[]> {
  const { m } = (await db.query<{ m: number }>('SELECT coalesce(max(id), 0)::int + 1000 AS m FROM circle.mandate')).rows[0]
  return [
    entry(2, 'motion:policy:adopt', '2026-11-21', { motion: 'mo-9301', n: 1, policy: 'mo-9301/1', applies: '2026-11-21', mandate: m, revoked: [] }),
    entry(3, 'motion:policy:adopt', '2026-11-21', { motion: 'mo-9302', n: 1, policy: 'mo-9302/1', applies: '2026-11-21', mandate: null, revoked: [] }),
    entry(4, 'motion:policy:adopt', '2026-12-01', { motion: 'mo-9303', n: 1, policy: 'mo-9303/1', applies: '2026-12-01', mandate: m + 1, revoked: [m] }),
    entry(5, 'motion:policy:end', '2026-12-10', { motion: 'mo-9304', n: 1, policy: 'mo-9303/1', ends: '2026-12-10', mandate: m + 1, revoked: [m + 1] }),
  ]
}

const policies = ['mo-9301/1', 'mo-9302/1', 'mo-9303/1']

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('operations', 'Operations') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('finance', 'operations', 'Finance') ON CONFLICT DO NOTHING`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve makes the same mandates and copies, row for row', async () => {
  await db.query('SAVEPOINT logged')
  const log = await logged()
  try {
    await fold(log)
  } catch (e) {
    await db.query('ROLLBACK TO SAVEPOINT logged')
    throw e
  }
  const state = replay(log, termed)
  const [first, second] = [Number(log[0].payload.mandate), Number(log[2].payload.mandate)]
  assert.deepEqual(state.mandates.get(first), {
    id: first, policy: 'mo-9301/1', issuer: 'ag', grantee: 'finance', power: 'pay-supplier', per: null, procedure: null, scope: null,
    from: '2026-11-21', until: null, revoked: '2026-12-01',
  })
  assert.equal(state.mandates.get(second)?.revoked, '2026-12-10')
  assert.deepEqual([...state.copies.values()], [{ table: 'publication', policy: 'mo-9302/1', from: '2026-11-21', until: null, revoked: null }])
  assert.deepEqual(await against(db, state, policies), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses a policy granted twice, and an end naming a mandate its policy did not grant', async () => {
  const log = await logged()
  assert.throws(() => replay([...log.slice(0, 2), { ...log[1], n: 6 }], termed), /entry 6 grants what mo-9302\/1 grants, and it is granted already/)
  const wrong = { ...log[3], payload: { ...log[3].payload, mandate: 1 } }
  assert.throws(() => replay([...log.slice(0, 3), wrong], termed), /entry 5 ends mo-9303\/1's mandate 1, where it granted/)
})

test('replay starts from the mandates and copies the founding carried', async () => {
  const carried = {
    tables: [
      { table: 'circle.mandate', rows: [{ id: 9401, grantee: 'ag', issuer: 'ag', parent: null, power: 'adopt-policy', policy: 'mo-9401/1', template: null, currency: 'EUR', limit: null, budget: null, per: null, procedure: 'consent', scope: null, from: '2026-01-01', until: null, revoked: null }] },
      { table: 'circle.publication', rows: [{ id: 9401, policy: 'mo-9402/1', parts: ['circles'], from: '2026-01-01', until: null, revoked: '2026-06-01' }] },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', '2026-01-01', { carried })
  const state = replay([founding], termed)
  assert.deepEqual([...state.mandates.keys()], [9401])
  assert.deepEqual([...state.copies.keys()], ['publication/mo-9402/1'])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  assert.deepEqual(await against(db, state, ['mo-9401/1', 'mo-9402/1']), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
