// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by project's SQL folds and replayed
// by its evolve gives the same projects and milestones, row for row;
// evolve refuses a project made twice, a milestone number taken and a
// budget or a milestone on an archived project, as the folds and triggers
// refuse them, and an event on a project or a milestone not there, which
// the folds would pass over; replay starts from the projects and
// milestones the founding carried, folded by the SQL folds too. Run by
// `cella test slice project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay as replayed, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const replay = (entries: Entry[]) => replayed(entries, base)
const sacha = 'sacha@evolved.example'
let circle = ''

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sacha, date: '2041-02-03', payload, v: versions })
const create = (n: number, project: string, title: string) =>
  entry(n, 'project:project:create', { project, circle, started: '2041-02-03', title, summary: `${title}, built.`, due: '2041-06-30' })
const add = (n: number, project: string, m: number, title: string, due: string | null = null) =>
  entry(n, 'project:milestone:add', { project, circle, n: m, title, due })
const complete = (n: number, project: string, m: number, completed: string) =>
  entry(n, 'project:milestone:complete', { project, circle, n: m, completed })
const budget = (n: number, project: string, amount: number) => entry(n, 'project:project:budget', { project, amount, circle, currency: base })
const icon = (n: number, project: string, name: string | null) => entry(n, 'project:project:icon', { project, icon: name, circle })
const archive = (n: number, project: string, archived: string) => entry(n, 'project:project:archive', { project, circle, archived })
const save = (n: number, project: string) => entry(n, 'project:body:save', { project, snapshot: null })

// The fixture log: two projects started; the first given two milestones,
// one completed twice, keeping its first day, a budget set and reset, an
// icon set and cleared, then archived twice; the second given a
// milestone, an icon and a budget, and a body's save, which changes no
// row.
const log = (): Entry[] => [
  create(1, 'evolved-shop', 'Shop'),
  create(2, 'evolved-press', 'Press'),
  add(3, 'evolved-shop', 1, 'Design'),
  add(4, 'evolved-shop', 2, 'Build', '2041-05-01'),
  complete(5, 'evolved-shop', 1, '2041-03-01'),
  complete(6, 'evolved-shop', 1, '2041-03-09'),
  budget(7, 'evolved-shop', 950000),
  budget(8, 'evolved-shop', 1200000),
  icon(9, 'evolved-shop', 'rocket'),
  icon(10, 'evolved-shop', null),
  archive(11, 'evolved-shop', '2041-04-01'),
  archive(12, 'evolved-shop', '2041-04-02'),
  add(13, 'evolved-press', 1, 'Proof', '2041-03-15'),
  icon(14, 'evolved-press', 'printer'),
  budget(15, 'evolved-press', 30000),
  save(16, 'evolved-press'),
]

// Folds each of project's entries by its own fold, as `cella.fold_log`
// does, then each entry's erasures.
async function fold(entries: Entry[]) {
  const by: Record<string, string> = {
    'project:project:create': 'project.fold_create',
    'project:milestone:add': 'project.fold_add',
    'project:milestone:complete': 'project.fold_complete',
    'project:project:budget': 'project.fold_budget',
    'project:project:icon': 'project.fold_icon',
    'project:project:archive': 'project.fold_archive',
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
  circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same projects and milestones, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ['evolved-press', 'evolved-shop'])
  const shop = state.get('evolved-shop')
  assert.deepEqual([shop?.budget, shop?.icon, shop?.archived], [1200000, null, '2041-04-01'])
  assert.deepEqual(shop?.milestones.map((m) => [m.n, m.completed]), [[1, '2041-03-01'], [2, null]])
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses a project made twice, a number taken, a milestone not there, an archived project changed and an event on a project not there', () => {
  assert.throws(() => replay([...log(), create(17, 'evolved-press', 'Again')]), /entry 17 creates evolved-press, which is already there/)
  assert.throws(() => replay([...log(), add(17, 'evolved-press', 1, 'Again')]), /entry 17 adds milestone 1 to evolved-press, which is taken/)
  assert.throws(() => replay([...log(), complete(17, 'evolved-press', 4, '2041-04-01')]), /entry 17 names milestone 4 of evolved-press, which it does not have/)
  assert.throws(() => replay([...log(), budget(17, 'evolved-shop', 1)]), /entry 17 has evolved-shop budgeted, which was archived on 2041-04-01/)
  assert.throws(() => replay([...log(), add(17, 'evolved-shop', 3, 'Late')]), /entry 17 has evolved-shop added, which was archived/)
  assert.throws(() => evolve(null, { type: 'archived', n: 18, project: 'evolved-nobody', day: '2041-04-01' }, base), /entry 18 has evolved-nobody archived, which no create made/)
})

test('replay starts from the projects and milestones the founding carried, folded by the SQL folds too', async () => {
  const project = {
    id: 'carried-mill', title: 'Mill', circle, summary: 'A mill.', started: '2041-01-10', due: null, currency: base, budget: '500000',
    archived: null, body: null, icon: 'gear',
  }
  const milestone = { circle, project: 'carried-mill', n: 1, title: 'Survey', due: '2041-02-01', completed: null }
  const founding = entry(1, 'membership-motion:scope:found', {
    carried: { tables: [{ table: 'project.project', rows: [project] }, { table: 'project.milestone', rows: [milestone] }] },
  })
  const logged = [founding, complete(2, 'carried-mill', 1, '2041-02-04'), add(3, 'carried-mill', 2, 'Grind'), budget(4, 'carried-mill', 600000)]
  const state = replay(logged)
  const { body: _, ...held } = project
  assert.deepEqual(state.get('carried-mill'), {
    ...held,
    budget: 600000,
    milestones: [
      { ...milestone, completed: '2041-02-04' },
      { circle, project: 'carried-mill', n: 2, title: 'Grind', due: null, completed: null },
    ],
  })
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each of project's entries by its own fold, then each entry's
  // erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // projects or milestones.
  await db.query('DELETE FROM project.milestone')
  await db.query('DELETE FROM project.project')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
