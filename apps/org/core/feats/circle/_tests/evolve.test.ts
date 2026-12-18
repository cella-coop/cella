// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding only the app's core, in a transaction rolled back
// after: the log folded by circle's SQL folds and replayed by its evolve,
// from the state a founding carries, gives the same circles, roles,
// seats, layout, shown groups, hidden items, enabled features, icons,
// installs and views, row for row, as `against` compares them; evolve
// refuses an amendment, a show, a hide, an enable, an install or a
// retire that says the record was other than it is, one of a record
// that is not there, and a view saved twice, as the folds do; and a seat
// ended where its entry names none, or an icon or a hide of a circle
// there is not, is no change. Run by `cella test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { carried, evolve, none, replay, versions, type Admits, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const [ana, bo, cy] = ['ana@evolved.example', 'bo@evolved.example', 'cy@evolved.example']
const admit = 'test:member:admit'
const admits: Admits = (e) => (e.op === admit ? e.payload : null)

// Circle's entries carry its versions, as the notary stamps them; an
// admission's, another slice's entry, carries none of circle's.
const entry = (n: number, op: string, date: string, payload: Record<string, unknown>): Entry =>
  ({ n, op, actor: ana, date, payload, v: op.startsWith('circle:') ? versions : {} })

// The founding: circle's tables as the database holds them before the
// log, carried as `cella.carry` carries them.
let founding: Entry
// The first seat id the log's seats take.
let seat = 0

// The fixture log: a circle made and amended twice, its procedure
// then its name; a capped role made in it and amended, its cap lifted;
// a person seated as a member and in the role, a role seated as a member,
// and an admission seating a member of the assembly; the person's
// membership and the role's ended, and an ending naming no seat; the
// layout arranged twice, dismissing what waited, a group renamed between;
// both groups shown in the circle and both items hidden, by a seat and
// by a motion, and a hide in a circle there is not; a feature enabled,
// another enabled and disabled; an icon set, and one of a circle there is
// not; a view saved; two feats installed, one retired and reinstated;
// and the layout arranged a third time, dropping a group and an item, so
// the circle's showing of the one and hiding of the other go; and a
// tenure of the role held for a project, by the published tenure write's
// entry, seated and ended.
const log = (): Entry[] => {
  const s = (i: number) => seat + i
  const was = (...feats: string[]) => [...live, ...feats].sort()
  return [
    entry(2, 'circle:circle:create', '2041-02-01', { circle: 'ops', name: 'Ops', purpose: 'Runs the place', bundle: [], copies: [] }),
    entry(3, 'circle:circle:amend', '2041-02-02', { circle: 'ops', procedure: 'majority', was: { procedure: 'consent' } }),
    entry(4, 'circle:circle:amend', '2041-02-03', { circle: 'ops', name: 'Operations', was: { name: 'Ops' } }),
    entry(5, 'circle:role:make', '2041-02-03', { role: 'steward', circle: 'ops', name: 'Steward', duty: 'Keeps the keys', holders: 2 }),
    entry(6, 'circle:role:amend', '2041-02-04', { role: 'steward', holders: null, duty: 'Keeps every key', was: { holders: 2, duty: 'Keeps the keys' } }),
    entry(7, 'circle:seat:add', '2041-02-05', { seat: s(0), circle: 'ops', member: ana, role: '' }),
    entry(8, 'circle:seat:add', '2041-02-05', { seat: s(1), circle: 'ops', member: bo, role: 'steward' }),
    entry(9, 'circle:role:seat', '2041-02-06', { seat: s(2), circle: 'ops', role: 'steward' }),
    entry(10, admit, '2041-02-06', { seat: s(3), circle: 'ag', member: cy }),
    entry(11, admit, '2041-02-06', { seat: null, circle: 'ag', member: bo }),
    entry(12, 'circle:seat:remove', '2041-02-07', { seat: s(0), circle: 'ops', role: '' }),
    entry(13, 'circle:seat:remove', '2041-02-07', { seat: 0, circle: 'ops', role: '' }),
    entry(14, 'circle:role:unseat', '2041-02-08', { seat: s(2), circle: 'ops' }),
    entry(15, 'circle:feature:arrange', '2041-02-09', {
      circle: 'ag', was: layout, features: 'Books: circle.circles, circle.mandates; People: person.people', groups: ['books', 'people'],
      installed, waiting,
    }),
    entry(16, 'circle:circle:arrange', '2041-02-10', {
      circle: 'ag', was: 'Books: circle.circles, circle.mandates; People: person.people',
      features: 'Ledger: circle.circles; People: person.people, circle.mandates', groups: ['books', 'people'],
      installed, waiting: [],
    }),
    entry(17, 'circle:group:show', '2041-02-11', { circle: 'ops', group: 'people', shown: true, was: false }),
    entry(18, 'circle:circle:show', '2041-02-11', { circle: 'ops', group: 'books', shown: true, was: false }),
    entry(19, 'circle:item:hide', '2041-02-11', { circle: 'ops', item: 'circle.mandates', hidden: true, was: false }),
    entry(20, 'circle:circle:hide-item', '2041-02-11', { circle: 'ops', item: 'circle.circles', hidden: true, was: false }),
    entry(21, 'circle:item:hide', '2041-02-11', { circle: 'nowhere', item: 'person.people', hidden: true, was: false }),
    entry(22, 'circle:feature:enable', '2041-02-12', { circle: 'ops', feature: 'expense', enabled: true, was: false }),
    entry(23, 'circle:circle:enable', '2041-02-12', { circle: 'ops', feature: 'task', enabled: true, was: false }),
    entry(24, 'circle:feature:enable', '2041-02-12', { circle: 'ops', feature: 'task', enabled: false, was: true }),
    entry(25, 'circle:circle:icon', '2041-02-12', { circle: 'ops', icon: 'leaf' }),
    entry(26, 'circle:circle:icon', '2041-02-12', { circle: 'nowhere', icon: 'leaf' }),
    entry(27, 'circle:view:save', '2041-02-13', {
      view: 'evolved01', circle: 'ops', collection: 'expenses', name: 'Mine', published: true,
      spec: { sort: 'date', filter: { zone: [2, { b: 1, a: 2 }], area: 'north' } },
    }),
    entry(28, 'circle:circle:install', '2041-02-14', { names: 'zeta, yota', feats: ['yota', 'zeta'], was: was() }),
    entry(29, 'circle:circle:retire', '2041-02-15', { names: 'zeta', feats: ['zeta'], grafts: [], was: was('yota', 'zeta') }),
    entry(30, 'circle:circle:install', '2041-02-16', { names: 'zeta', feats: ['zeta'], was: was('yota') }),
    entry(31, 'circle:circle:retire', '2041-02-17', { names: 'yota', feats: ['yota'], grafts: [], was: was('yota', 'zeta') }),
    entry(32, 'circle:circle:arrange', '2041-02-18', {
      circle: 'ag', was: 'Ledger: circle.circles; People: person.people, circle.mandates',
      features: 'People: person.people, circle.mandates', groups: ['people'], installed, waiting: [],
    }),
    entry(33, 'circle:seat:add', '2041-02-19', { seat: s(4), circle: 'ops', member: cy, role: 'steward', held: 'projects/p-1' }),
    entry(34, 'circle:seat:add', '2041-02-19', { seat: s(5), circle: 'ops', member: ana, role: 'steward', held: 'projects/p-2' }),
    entry(35, 'circle:seat:remove', '2041-02-20', { seat: s(5), circle: 'ops', member: ana, role: 'steward', held: 'projects/p-2' }),
  ]
}
let layout = ''
// The feats installed and not retired before the log.
let live: string[] = []
// The features installed, and those waiting in the default group.
let installed: string[] = []
let waiting: string[] = []

// Folds each entry by circle's own fold, as `cella.fold_log` does.
const folds: Record<string, string> = {
  'circle:circle:create': 'fold_create', 'circle:circle:amend': 'fold_amend', 'circle:feature:arrange': 'fold_arrange',
  'circle:circle:arrange': 'fold_arrange', 'circle:role:make': 'fold_role_make', 'circle:role:amend': 'fold_role_amend',
  'circle:seat:add': 'fold_seat_add', 'circle:seat:remove': 'fold_seat_remove', 'circle:role:seat': 'fold_role_seat',
  'circle:role:unseat': 'fold_role_unseat', [admit]: 'fold_admitting',
  'circle:group:show': 'fold_show', 'circle:circle:show': 'fold_show', 'circle:item:hide': 'fold_hide',
  'circle:circle:hide-item': 'fold_hide', 'circle:feature:enable': 'fold_enable', 'circle:circle:enable': 'fold_enable',
  'circle:circle:icon': 'fold_icon', 'circle:view:save': 'fold_view', 'circle:circle:install': 'fold_install',
  'circle:circle:retire': 'fold_retire',
}
async function fold(entries: Entry[]) {
  for (const e of entries) {
    await db.query(`SELECT circle.${folds[e.op]}($1)`, [{ ...e, cause: null }])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  // The log's circles: the assembly it admits to, and no mandate of the
  // default bundle, so a circle's creation copies none.
  await db.query(`DELETE FROM circle.mandate WHERE template IS NOT NULL OR circle.templated(grantee, scope)`)
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'General assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('member', 'ag', 'Member') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO cella.ref_kind (kind, owner) VALUES ('projects', 'project') ON CONFLICT DO NOTHING`)
  const tables = ['circle', 'role', 'member', 'tenure', 'feature_group', 'feature', 'known', 'shown', 'hidden', 'enabled_feature', 'installed_feat', 'view']
  const rows: Record<string, unknown>[][] = []
  for (const t of tables) {
    rows.push((await db.query<{ rows: Record<string, unknown>[] }>(
      `SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') AS rows FROM circle.${t} x`)).rows[0].rows)
  }
  founding = entry(1, 'test:scope:found', '2041-01-31', { carried: { tables: tables.map((t, i) => ({ table: `circle.${t}`, rows: rows[i] })) } })
  seat = Number((await db.query<{ n: string }>(`SELECT nextval('circle.seat_id') + 100 AS n`)).rows[0].n)
  layout = (await db.query<{ l: string }>('SELECT circle.layout() AS l')).rows[0].l
  installed = (await db.query<{ f: string }>('SELECT f FROM circle.installed() f')).rows.map((r) => r.f)
  waiting = (await db.query<{ f: string }>('SELECT f FROM circle.waiting() f')).rows.map((r) => r.f)
  live = (await db.query<{ f: string }>('SELECT f FROM circle.live() f')).rows.map((r) => r.f)
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same circles, roles, seats, layout, features, installs and views, row for row', async () => {
  const state = replay([founding, ...log()], admits)
  assert.deepEqual(state.circles.get('ops'), { id: 'ops', name: 'Operations', assembly: false, purpose: 'Runs the place', procedure: 'majority', icon: 'leaf' })
  assert.deepEqual(state.roles.get('steward'), { id: 'steward', circle: 'ops', name: 'Steward', duty: 'Keeps every key', holders: null })
  assert.deepEqual(state.members.get(seat), { id: seat, circle: 'ops', person: ana, role: null, since: '2041-02-05', until: '2041-02-07' })
  assert.deepEqual(state.members.get(seat + 2), { id: seat + 2, circle: 'ops', person: null, role: 'steward', since: '2041-02-06', until: '2041-02-08' })
  assert.deepEqual(state.tenures.get(seat + 3), { id: seat + 3, holder: cy, role: 'member', circle: 'ag', held: null, since: '2041-02-06', until: null })
  assert.deepEqual(state.tenures.get(seat + 4), { id: seat + 4, holder: cy, role: 'steward', circle: 'ops', held: 'projects/p-1', since: '2041-02-19', until: null })
  assert.equal(state.tenures.get(seat + 5)?.until, '2041-02-20')
  assert.deepEqual([...state.groups.values()], [{ id: 'people', name: 'People', position: 0 }])
  assert.deepEqual(state.features.get('circle.mandates'), { feat: 'circle.mandates', group: 'people', position: 1 })
  assert.deepEqual([...state.shown.keys()].filter((k) => k.startsWith('ops/')), ['ops/people'])
  assert.deepEqual([...state.hidden.keys()].filter((k) => k.startsWith('ops/') || k.startsWith('nowhere/')), ['ops/circle.mandates'])
  assert.deepEqual([...state.enabled.keys()].filter((k) => k.startsWith('ops/')), ['ops/expense'])
  assert.deepEqual(state.installs.get('zeta'), { feat: 'zeta', retired: null })
  assert.deepEqual(state.installs.get('yota'), { feat: 'yota', retired: '2041-02-17' })
  assert.deepEqual(state.views.get('evolved01')?.spec, { sort: 'date', filter: { zone: [2, { b: 1, a: 2 }], area: 'north' } })
  assert.deepEqual(await against(db, state), [])
})

test('against names a row evolve holds unlike its fold, and one the fold holds alone', async () => {
  const state = replay([founding, ...log()], admits)
  state.roles.set('steward', { ...state.roles.get('steward')!, holders: 3 })
  state.circles.delete('ops')
  state.views.set('evolved01', { ...state.views.get('evolved01')!, spec: { sort: 'name' } })
  const differ = await against(db, state)
  assert.equal(differ.length, 3)
  assert.match(differ[0], /^circle.circle ops: folded, and evolved from no entry$/)
  assert.match(differ[1], /^circle.role steward: evolved .*"holders":3.*, folded .*"holders":null/)
  assert.match(differ[2], /^circle.view evolved01: evolved .*"spec":\{"sort":"name"\}.*, folded .*"spec":\{"filter":\{"area":"north","zone":\[2,\{"a":2,"b":1\}\]\},"sort":"date"\}/)
})

test('evolve refuses a write saying the record was other than it is, or of one not there, as the folds do', async () => {
  const state = replay([founding, ...log()], admits)
  assert.throws(() => evolve(state, { type: 'amended', n: 40, circle: 'ops', was: { name: 'Ops' }, name: 'Ops', purpose: null, procedure: null }),
    /entry 40 says ops was \{"name":"Ops"\}/)
  assert.throws(() => evolve(state, { type: 'remade', n: 41, role: 'keeper', was: {}, name: 'Keeper', duty: null }), /entry 41 amends the keeper role, which evolve has none of/)
  assert.throws(() => evolve(state, { type: 'arranged', n: 42, circle: 'ag', was: '', features: '', groups: [], installed: [] }),
    /entry 42 says the features of ag were , where evolve has People: person.people, circle.mandates/)
  assert.throws(() => evolve(state, { type: 'shown', n: 43, circle: 'ops', group: 'people', shown: true, was: false }),
    /entry 43 says that before it ops showing people was false, where evolve has the opposite/)
  assert.throws(() => evolve(state, { type: 'enabled', n: 44, circle: 'ops', feature: 'task', enabled: false, was: true }),
    /entry 44 says that before it ops enabling task was true/)
  assert.throws(() => evolve(state, { type: 'installed', n: 45, feats: ['yota'], was: live }),
    /entry 45 says the coop had .* installed before it, where evolve has .*zeta/)
  assert.throws(() => evolve(state, { type: 'viewed', n: 46, view: 'evolved01', circle: 'ops', collection: 'expenses', name: 'Again', spec: {}, published: false }),
    /entry 46 saves the view evolved01, which evolve has already/)
  assert.throws(() => evolve(state, { type: 'viewed', n: 47, view: 'evolved02', circle: 'nowhere', collection: 'expenses', name: 'Lost', spec: {}, published: false }),
    /entry 47 saves the view evolved02 to nowhere, which evolve has no circle of/)
  for (const [n, op, payload, refused] of [
    [40, 'circle:circle:amend', { circle: 'ops', name: 'Ops', was: { name: 'Ops' } }, /entry 40 says ops was/],
    [43, 'circle:group:show', { circle: 'ops', group: 'people', shown: true, was: false }, /entry 43 says that before it ops showing people was false/],
    [44, 'circle:feature:enable', { circle: 'ops', feature: 'task', enabled: false, was: true }, /entry 44 says that before it ops enabling task was true/],
    [45, 'circle:circle:install', { names: 'yota', feats: ['yota'], was: live }, /entry 45 says the coop had/],
    [46, 'circle:view:save', { view: 'evolved01', circle: 'ops', collection: 'expenses', name: 'Again', spec: {}, published: false }, /duplicate key/],
  ] as const) {
    await db.query('SAVEPOINT refused')
    await assert.rejects(fold([entry(n, op, '2041-02-19', payload)]), refused)
    await db.query('ROLLBACK TO SAVEPOINT refused')
  }
})

test('replay starts from the state the founding carried, and nothing else carries any', () => {
  const state = carried(founding)!
  assert.equal(state.circles.get('ag')?.assembly, true)
  assert.equal(carried({ ...founding, n: 2 }), null)
  assert.deepEqual(replay([]), none())
})

test('replay refuses an entry of circle\'s holding no version, and makes an admission\'s seat at its latest', () => {
  const [created, ...rest] = log()
  assert.throws(() => replay([founding, { ...created, v: {} }]), /entry 2, circle:circle:create, holds no version of created/)
  assert.equal(replay([founding, created, ...rest], admits).tenures.get(seat + 3)?.holder, cy)
})
