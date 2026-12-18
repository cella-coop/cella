// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the membership and project feats
// and this graft, in a transaction rolled back after: the log folded by
// membership-project's SQL folds and replayed by its evolve gives the
// same shares and project members, row for row, a placing written whole replacing the
// one before it and one of no lead and no members leaving none, and
// another slice's entry changing nothing; replay starts from the shares
// and project members the founding carried. Run by `cella test slice
// membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const camille = 'camille@evolved.example'
let base = ''

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: camille, date: '2041-02-03', payload, v: versions })

// Folds each of membership-project's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'membership-project:project:share') {
      await db.query('SELECT membership_project.fold_share($1)', [{ ...e, cause: null }])
    } else if (e.op === 'membership-project:project:place') {
      await db.query('SELECT membership_project.fold_place($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SELECT set_config('cella.clock', '2041-02-03', true)`)
  for (const [address, name] of [[sacha, 'Sacha Evolved'], [camille, 'Camille Evolved']]) {
    await db.query(
      `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, $2) ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2040-03-01', 1)`,
      [address, name],
    )
  }
  await db.query(
    `INSERT INTO project.project (id, title, started, budget) VALUES ('evolved-site', 'Evolved, site', '2041-01-02', cella.amount(100000)), ('evolved-book', 'Evolved, book', '2041-01-02', cella.amount(50000))`,
  )
  base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same shares and project members, row for row', async () => {
  const log = [
    entry(1, 'membership-project:project:share', { project: 'evolved-site', member: sacha, amount: 60000, currency: base, circle: 'assembly', share: 9301, granted: '2041-02-03' }),
    entry(2, 'membership-project:project:share', { project: 'evolved-site', member: camille, amount: 20000, circle: 'assembly', share: 9302, granted: '2041-02-04' }),
    entry(3, 'membership-project:project:place', { project: 'evolved-site', lead: sacha, members: [sacha, camille], circle: 'assembly' }),
    entry(4, 'membership-project:project:place', { project: 'evolved-book', lead: camille, members: [], circle: 'assembly' }),
    entry(5, 'membership-project:project:place', { project: 'evolved-site', lead: null, members: [camille], circle: 'assembly' }),
    entry(6, 'membership-project:project:place', { project: 'evolved-book', lead: null, members: [], circle: 'assembly' }),
    entry(7, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log, base)
  assert.deepEqual([...state.shares.values()], [
    { id: 9301, project: 'evolved-site', member: sacha, currency: base, amount: 60000, granted: '2041-02-03' },
    { id: 9302, project: 'evolved-site', member: camille, currency: base, amount: 20000, granted: '2041-02-04' },
  ])
  assert.deepEqual([...state.placed.values()], [{ project: 'evolved-site', lead: null, members: [camille] }])
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay starts from the shares and project members the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = {
    tables: [
      { table: 'membership_project.share', rows: [{ circle, id: 9311, project: 'evolved-book', member: sacha, currency: base, amount: '30000', granted: '2041-01-20' }] },
      { table: 'membership_project.lead', rows: [{ project: 'evolved-book', member: sacha }] },
      { table: 'membership_project.member', rows: [{ project: 'evolved-book', member: sacha }, { project: 'evolved-site', member: camille }] },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [
    founding,
    entry(2, 'membership-project:project:share', { project: 'evolved-book', member: camille, amount: 10000, currency: base, circle, share: 9312, granted: '2041-02-03' }),
    entry(3, 'membership-project:project:place', { project: 'evolved-site', lead: camille, members: [], circle }),
  ]
  const state = replay(logged, base)
  assert.deepEqual([...state.shares.keys()], [9311, 9312])
  assert.deepEqual([...state.placed.values()], [
    { project: 'evolved-book', lead: sacha, members: [sacha] },
    { project: 'evolved-site', lead: camille, members: [] },
  ])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
