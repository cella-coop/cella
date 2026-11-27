// The reads scenario: a collection read in SQL, a page at a time. The
// composer over rows of its own, sorted, grouped, and through a lens; every
// collection's read composed and run on a seeded Lanterne, each badge
// and date column's key holding what it shows, each field sorting either
// way; every row's created, updated and their actors from the log, and
// none of them to a reader hidden the row, each id's two entries those a
// read of the whole log finds; and the built shell paging
// fifty thousand time entries, sorted and grouped, its text filter, its
// counts and the viewer's own views' tallies, outside dev mode. Run by
// `cella test e2e reads`. Under `cella test e2e --since` it reads only the
// collections of the slices the diff reaches, and leaves out the core's
// composer over rows of its own and `cella.made` (`walk.ts`).
// walks: collections

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import pg from 'pg'
import { composed, counts, made, named, page, read, single, tallied, today, values, type Condition, type Deps, type Keep, type Sort, type Source } from '@cella/org-db'
import * as contactApi from '@cella/org-contact/api'
import { fields, limits, wheres } from '@cella/org-ui/models'
import { slices, source } from '#lib/server/slices.ts'
import type { Reader } from '#lib/server/calls.ts'
import { reader, sign } from './lanterne.ts'
import { Shell } from './serve.ts'
import * as walk from './walk.ts'

// Contact's commands, each called with one item, answering that write's outcome.
const add = single(contactApi.add)
const update = single(contactApi.update)

// The client sides' columns, with their components stubbed: what the
// columns show is plain code, which runs here as in the browser.
const stub = `
const names = ['goto', 'refreshAll', 'invalidate', 'invalidateAll', 'applyAction', 'enhance', 'deserialize', 'page', 'navigating', 'updated']
export async function resolve(spec, ctx, next) {
  if (spec.endsWith('.svelte') || spec.endsWith('.css') || spec.startsWith('$app/') || spec.startsWith('phosphor-svelte/')) {
    return { url: 'data:text/javascript,' + encodeURIComponent('export default {};' + names.map((n) => 'export const ' + n + ' = () => {};').join('')), shortCircuit: true }
  }
  return next(spec, ctx)
}`
register(`data:text/javascript,${encodeURIComponent(stub)}`)
const { columns, extending, look, providing, views } = await import('#lib/slices.ts')
// calls.ts itself reaches the UI registry (its views, columns), so it is
// imported the same way, after the stub, never statically.
const { item, needing, offers } = await import('#lib/server/calls.ts')

// A reader signed in as `actor`, lensed to `lens` where given, as a
// cookie would name it.
const reading = (actor: string, lens: string | null = null): Reader => ({
  actor,
  session: null,
  cookies: { get: (name: string) => (name === 'cella-lens' && lens ? lens : undefined) },
})

const su = new pg.Client()
const shell = new Shell(su)
let app: pg.Client

const hugo = 'hugo@lanterne.example'
const julien = 'julien@lanterne.example'
const camille = 'camille@lanterne.example'
// Brand's own, no lead and no finance: Brand and Care alone, narrower
// than finance's ag, operations and hiring.
const sofia = 'sofia@lanterne.example'

// Reads as `actor` on the app's role.
const as = async (actor: string) => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor])
  return app
}

before(async () => {
  await su.connect()
  // The host loads fifty thousand time entries around the notary,
  // as only a superuser may.
  await su.query('SET cella.unbound = on')
  await shell.start('2026-10-24')
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
  await shell.stop()
  await su.end()
})

// What a walk of the diff's slices leaves out (`walk.ts`): the core's,
// which only a whole walk reads, and a test reading only collections the
// walk does not take.
const core = { skip: !walk.whole && "the core's, read on a whole walk alone" }
const takes = (...names: string[]) => ({ skip: !names.some((n) => walk.collection(n)) && `the walk takes none of ${names.join(', ')}` })

// Three invoices of their own, and a client for two of them.
const invoices: Source = {
  rows: [
    {
      sql: `SELECT * FROM (VALUES ('a', 'unpaid', '2026-08-02', 1000, 1000), ('b', 'overdue', '2026-10-01', 500, 300), ('c', 'paid', '2026-10-20', 200, 0))
              v(id, state, issued, total, owed)`,
      order: 'issued DESC',
    },
  ],
  fields: [`SELECT * FROM (VALUES ('a', 'Nuvola Énergie'), ('c', 'Les Halles')) v(id, client)`],
}

test('the composer reads the rows it keeps in the order they list in, a page of them, with each extension\'s fields', core, async () => {
  const db = await as(hugo)
  assert.deepEqual(
    (await page(db, invoices, { where: [] })).map((r) => r.id),
    ['c', 'b', 'a'],
  )
  assert.deepEqual(await page(db, invoices, { where: [] }, 1, 1), [{ id: 'b', state: 'overdue', issued: '2026-10-01', total: 500, owed: 300 }], 'an invoice with no client has no client field')
  assert.deepEqual((await page(db, invoices, { where: [{ field: 'state', is: ['unpaid', 'overdue'] }] })).map((r) => r.id), ['b', 'a'])
  assert.deepEqual((await page(db, invoices, { where: [], q: { text: 'nUvO', keys: ['client', 'state'] } })).map((r) => r.id), ['a'], 'the filter holds in any case')
  assert.deepEqual(await page(db, invoices, { where: [], q: { text: 'nuvo', keys: ['state'] } }), [], 'only in the keys it names')
})

test('a sort orders the rows a keep keeps by any field either way, a number as a number, a row with none last, before a page is cut', core, async () => {
  const db = await as(hugo)
  const ids = async (sort: Sort, limit?: number, offset = 0, where: { field: string; is: string[] }[] = []) =>
    (await page(db, invoices, { where, sort }, limit, offset)).map((r) => r.id)
  // As text, 1000 would come before 200 and 500.
  assert.deepEqual(await ids({ field: 'total', dir: 'asc' }), ['c', 'b', 'a'], 'money by its amount')
  assert.deepEqual(await ids({ field: 'total', dir: 'desc' }), ['a', 'b', 'c'])
  assert.deepEqual(await ids({ field: 'issued', dir: 'asc' }), ['a', 'b', 'c'], 'a date by its day')
  assert.deepEqual(await ids({ field: 'issued', dir: 'desc' }), ['c', 'b', 'a'])
  assert.deepEqual(await ids({ field: 'client', dir: 'asc' }), ['c', 'a', 'b'], 'an extension\'s field, a row without it last')
  assert.deepEqual(await ids({ field: 'client', dir: 'desc' }), ['a', 'c', 'b'], 'last either way')
  assert.deepEqual(await ids({ field: 'total', dir: 'asc' }, 1, 1), ['b'], 'the page is cut from the sorted rows')
  assert.deepEqual(await ids({ field: 'total', dir: 'desc' }, 2, 1), ['b', 'c'])
  assert.deepEqual(await ids({ field: 'total', dir: 'asc' }, undefined, 0, [{ field: 'state', is: ['unpaid', 'overdue'] }]), ['b', 'a'], 'over the rows the conditions keep')
  assert.deepEqual(await ids({ field: 'nothing', dir: 'asc' }), ['c', 'b', 'a'], 'a field no row holds leaves the collection\'s order')
})

test('a group orders the rows by its field\'s value, the given values first, a row with none last, before the sort and the page, and counts each group whole', core, async () => {
  const db = await as(hugo)
  const ids = async (keep: Keep, limit?: number, offset = 0) => (await page(db, invoices, keep, limit, offset)).map((r) => r.id)
  assert.deepEqual(await ids({ where: [], group: { field: 'state', values: ['overdue', 'unpaid'] } }), ['b', 'a', 'c'], 'the given values in their order, any other after them')
  assert.deepEqual(await ids({ where: [], group: { field: 'client', values: [] } }), ['c', 'a', 'b'], 'by value, a row with none last')
  assert.deepEqual(await ids({ where: [], group: { field: 'client', values: ['Nuvola Énergie'] } }), ['a', 'c', 'b'])
  assert.deepEqual(
    await ids({ where: [], group: { field: 'state', values: ['paid'] }, sort: { field: 'total', dir: 'desc' } }),
    ['c', 'b', 'a'],
    'the group before the sort',
  )
  assert.deepEqual(await ids({ where: [], group: { field: 'state', values: ['overdue', 'unpaid'] } }, 1, 1), ['a'], 'the page is cut from the grouped rows')
  const { groups } = await read(db, invoices, { keep: { where: [], group: { field: 'client', values: [] } }, limit: 1 })
  assert.deepEqual(groups, { 'Les Halles': 1, 'Nuvola Énergie': 1, '': 1 }, 'each group counted across every page, none under the empty value')
  const kept = await read(db, invoices, { keep: { where: [{ field: 'state', is: ['unpaid', 'overdue'] }], group: { field: 'client', values: [] } } })
  assert.deepEqual(kept.groups, { 'Nuvola Énergie': 1, '': 1 }, 'over the rows the keep keeps')
})

// Seven tasks of their own, in three states, for two people and no one.
const tasks: Source = {
  rows: [
    {
      sql: `SELECT * FROM (VALUES ('t1', 'todo', 'ana', 1), ('t2', 'todo', 'ben', 2), ('t3', 'todo', 'ana', 3), ('t4', 'todo', 'ana', 4),
              ('t5', 'doing', 'ben', 5), ('t6', 'doing', 'ana', 6), ('t7', 'done', NULL, 7)) v(id, state, owner, n)`,
      order: 'n',
    },
  ],
  fields: [],
}

test('a board reads its rows lane by lane, the first of each in the read\'s order, as many more of a lane as asked, and counts each lane whole', core, async () => {
  const db = await as(hugo)
  const lanes = (by: string[], more = {}, keep: Keep = { where: [] }) => read(db, tasks, { keep, lanes: { by, limit: 2, more } })
  const ids = (r: { rows: { id: string }[] }) => r.rows.map((x) => x.id)
  const one = await lanes(['state'])
  assert.deepEqual(ids(one), ['t1', 't2', 't5', 't6', 't7'], 'the first two of each lane, in the read\'s order')
  assert.deepEqual(one.cells, { todo: 4, doing: 2, done: 1 }, 'each lane counted whole')
  assert.deepEqual(ids(await lanes(['state'], { todo: 3 })), ['t1', 't2', 't3', 't5', 't6', 't7'], 'as many of a lane as asked')
  assert.deepEqual(ids(await lanes(['state'], {}, { where: [], sort: { field: 'n', dir: 'desc' } })), ['t7', 't6', 't5', 't4', 't3'], 'each lane\'s first by the sort')
  const kept = await lanes(['state'], {}, { where: [{ field: 'owner', is: ['ana'] }] })
  assert.deepEqual([ids(kept), kept.cells], [['t1', 't3', 't6'], { todo: 3, doing: 1 }], 'over the rows the keep keeps')
  const swum = await lanes(['owner', 'state'])
  assert.deepEqual(swum.cells, { ana: { todo: 3, doing: 1 }, ben: { todo: 1, doing: 1 }, '': { done: 1 } }, 'a swimlane\'s lanes under its value, no one\'s under the empty one')
  assert.deepEqual(ids(swum), ['t1', 't2', 't3', 't5', 't6', 't7'], 'two of each swimlane\'s lane')
  assert.deepEqual(ids(await lanes(['owner', 'state'], { ana: { todo: 3 } })), ['t1', 't2', 't3', 't4', 't5', 't6', 't7'], 'more of one swimlane\'s lane alone')
})

test('the composer counts and gives each enumeration\'s values, the month the scope\'s', core, async () => {
  const db = await as(hugo)
  assert.equal(await today(db), '2026-10-24', 'today is the verdict date')
  assert.deepEqual(
    await counts(db, invoices, [{ where: [] }, { where: [{ field: 'issued', within: 'month' }] }, { where: [{ field: 'issued', within: 'year' }] }, { where: [{ field: 'client', is: [''] }] }]),
    [3, 2, 3, 1],
    'a field the row has not is the empty value',
  )
  assert.deepEqual(await values(db, invoices, ['state', 'client']), { state: ['overdue', 'paid', 'unpaid'], client: ['Les Halles', 'Nuvola Énergie'] })
  assert.deepEqual(
    await read(db, invoices, { keep: { where: [{ field: 'state', is: ['paid'] }] }, counts: [{ where: [] }], values: ['state', 'nothing'] }),
    { rows: [{ id: 'c', state: 'paid', issued: '2026-10-20', total: 200, owed: 0, client: 'Les Halles' }], counts: [3], values: { state: ['overdue', 'paid', 'unpaid'], nothing: [] }, groups: {}, cells: {}, whole: false },
    'a page\'s rows, counts and values in one statement',
  )
})

test('under a lens the composer keeps the lensed circle\'s rows, and a select that names no circle reads whole', core, async () => {
  const db = await as(hugo)
  const owned: Source = {
    rows: [
      { sql: `SELECT * FROM (VALUES ('a', 'web'), ('b', 'brand'), ('c', NULL)) v(id, circle)`, order: 'id' },
      { sql: `SELECT * FROM (VALUES ('d')) v(id)`, order: 'id' },
    ],
    fields: [],
  }
  const lensed = { ...owned, lens: 'web' }
  assert.deepEqual((await page(db, lensed, { where: [] })).map((r) => r.id), ['a', 'c', 'd'], 'Web\'s row, the row that names no circle, and every row of the select that names none')
  assert.deepEqual(await counts(db, lensed, [{ where: [] }]), [3], 'the counts narrow with it')
  assert.equal((await read(db, lensed, { counts: [{ where: [] }] })).whole, false, 'a select names the circle, so the lens does not leave it whole')
  assert.equal((await read(db, { ...invoices, lens: 'web' }, { counts: [{ where: [] }] })).whole, true, 'no select names one: the lens leaves it whole')
  assert.deepEqual(await counts(db, { ...invoices, lens: 'web' }, [{ where: [] }]), [3], 'and keeps every row')
  assert.equal((await read(db, owned, { counts: [{ where: [] }] })).whole, false, 'with no lens there is nothing to leave whole')
})

const collections = slices.flatMap((s) => Object.keys(s.collections ?? {})).filter((c) => walk.collection(c))

test('every collection reads in one statement, as a worker and as finance', async () => {
  for (const actor of [camille, julien]) {
    const db = await as(actor)
    for (const name of collections) {
      const from = source(name) as Source
      const fs = fields(columns(name))
      const rows = await page(db, from, { where: [], q: { text: 'a', keys: fs.map((f) => f.key) } }, 5)
      assert.ok(rows.every((r) => typeof r.id === 'string'), `${name}'s rows each have an id, as text`)
      await counts(db, from, [{ where: [] }])
      await values(
        db,
        from,
        fs.filter((f) => f.type === 'enum').map((f) => f.key),
      )
    }
  }
})

// read-pushdown: a count asks `source` to join only the extensions a
// condition, a scope or a value names (its `need`), never every one a
// page's full row would; this fast path must read exactly what the full
// one does, as a worker and as finance, lensed or not.
test('a count with no field asked after needs no extension, whatever collection it reads, lensed or not, matching the full join', async () => {
  const circle = (await su.query<{ id: string }>('SELECT id FROM circle.circle ORDER BY id LIMIT 1')).rows[0]?.id ?? null
  for (const actor of [camille, julien]) {
    const db = await as(actor)
    for (const name of collections) {
      for (const lens of [null, circle]) {
        const full = await counts(db, source(name, lens) as Source, [{ where: [] }])
        const none = await counts(db, source(name, lens, new Set()) as Source, [{ where: [] }])
        assert.deepEqual(none, full, `${name}, lens ${lens}: a plain count matches whether every extension joins or none does`)
      }
    }
  }
})

// read-pushdown: a page joins over every row only the extensions a
// field it keeps, orders or counts by comes from, and the rest to the
// rows it draws alone (`shown`); each view's rows, each field's sort
// and the text filter read exactly what the full join does, row for row
// and field for field, as finance, who reads the most; a sort's
// direction changes no join, so each field sorts one way.
test('a page joining the extensions it only shows to the rows it draws reads every view and sort exactly as the full join', async () => {
  const db = await as(julien)
  let split = 0
  for (const name of collections) {
    const fs = fields(columns(name))
    const keeps: Keep[] = [
      ...views(name).map((p) => ({ where: wheres(p.where, fs) })),
      { where: [], q: { text: 'a', keys: fs.map((f) => f.key) } },
      ...fs.map((f) => ({ where: [], sort: { field: f.key, dir: 'desc' as const } })),
    ]
    for (const keep of keeps) {
      const lean = source(name, null, needing(name, named(keep))) as Source
      // A read naming a field of every extension joins none to the drawn
      // rows alone, and is the full join's own statement.
      if (!lean.shown?.length) {
        continue
      }
      const [full, drawn] = [await read(db, source(name) as Source, { keep, limit: 100 }), await read(db, lean, { keep, limit: 100 })]
      assert.deepEqual(drawn.rows, full.rows, `${name}, ${JSON.stringify(keep)}: the rows drawn, then shown, are the full join's`)
      split++
    }
  }
  assert.ok(!walk.whole || split > 50, `${split} reads joining an extension to the drawn rows alone compared with the full join`)
})

// read-pushdown: a group's own field is `named()`'s and `needing()`'s
// exactly as a sort's, so a list's or a table's rows, grouped group by
// group, must read exactly what the full join does too.
test('a page grouped by a field reads a production list\'s or table\'s rows, and their groups\' counts, exactly as the full join', takes('timesheets', 'accounts', 'payslips'), async () => {
  const db = await as(julien)
  let split = 0
  for (const name of ['timesheets', 'accounts', 'payslips']) {
    const by = look(name).by
    if (!by) {
      continue
    }
    const keep: Keep = { where: [], group: { field: by, values: [] } }
    const lean = source(name, null, needing(name, named(keep))) as Source
    if (!lean.shown?.length) {
      continue
    }
    const [full, drawn] = [await read(db, source(name) as Source, { keep, limit: 100 }), await read(db, lean, { keep, limit: 100 })]
    assert.deepEqual(drawn.rows, full.rows, `${name}, grouped by ${by}: the rows drawn, then shown, are the full join's`)
    assert.deepEqual(drawn.groups, full.groups, `${name}, grouped by ${by}: each group's count across every page matches too`)
    split++
  }
  assert.ok(split > 0, `${split} collections' grouped pushdown compared with the full join`)
})

// read-pushdown: `lanes.by` needs exactly the extensions `needing()`
// finds for it, as a sort's or a group's field does, so a board's lanes
// must read exactly what the full join does too, lane by lane.
test('a board reads its lanes, and their cells\' counts, exactly as the full join', takes('tasks', 'projects'), async () => {
  const db = await as(julien)
  let split = 0
  for (const [name, by] of [['tasks', ['status']], ['projects', ['circle', 'state']]] as [string, string[]][]) {
    const lanes = { by, limit: 25 }
    const lean = source(name, null, needing(name, by)) as Source
    if (!lean.shown?.length) {
      continue
    }
    const [full, drawn] = [await read(db, source(name) as Source, { keep: { where: [] }, lanes }), await read(db, lean, { keep: { where: [] }, lanes })]
    assert.deepEqual(drawn.rows, full.rows, `${name}: the lanes' rows drawn, then shown, are the full join's`)
    assert.deepEqual(drawn.cells, full.cells, `${name}: each lane's count across every page matches too`)
    split++
  }
  assert.ok(split > 0, `${split} boards' lanes pushdown compared with the full join`)
})

// read-pushdown: the pushed-down join reads exactly what the full join
// does for any reader, a lens narrowing both the same way, and a reader
// with narrower circles than finance's own.
test('a lensed reader\'s and a narrower reader\'s pushed-down read still match the full join', takes('timesheets', 'invoices', 'tasks'), async () => {
  const circle = (await su.query<{ id: string }>('SELECT id FROM circle.circle ORDER BY id LIMIT 1')).rows[0]?.id ?? null
  let split = 0
  for (const [actor, lens, names] of [
    [julien, circle, ['timesheets', 'invoices']],
    [sofia, null, ['timesheets', 'tasks']],
  ] as [string, string | null, string[]][]) {
    const db = await as(actor)
    for (const name of names) {
      const fs = fields(columns(name))
      // The owner's own first field, never an extension's, so needing()
      // needs none and the join still has one to push down to the rows
      // drawn alone.
      const keep: Keep = { where: [], sort: { field: fs[0]?.key ?? '', dir: 'desc' } }
      const lean = source(name, lens, needing(name, named(keep))) as Source
      if (!lean.shown?.length) {
        continue
      }
      const [full, drawn] = [await read(db, source(name, lens) as Source, { keep, limit: 100 }), await read(db, lean, { keep, limit: 100 })]
      assert.deepEqual(drawn.rows, full.rows, `${name}, ${actor}, lens ${lens}: pushed down matches the full join`)
      split++
    }
  }
  assert.ok(split > 0, `${split} reads compared for a lensed and a narrower reader`)
})

test('a tally or offers\' fast path still joins the one extension a where or a scope names; dropping it, which it never does, would break what the scope keeps', takes('timesheets'), async () => {
  const db = await as(julien)
  const name = 'timesheets'
  const need = (keys: string[]): Set<string> => {
    const by = providing(name)
    return new Set(keys.flatMap((k) => (by[k] ? [by[k]] : [])))
  }
  const booked = (await su.query<{ project: string; circle: string }>('SELECT b.project, e.circle FROM project_timesheet.booking b JOIN timesheet.entry e ON e.id = b.entry LIMIT 1')).rows[0]
  assert.ok(booked?.project, 'Lanterne books at least one time entry to a project')
  const scope: Condition[] = [{ field: 'project_id', is: [booked.project] }]
  const sources = {
    full: { ...(source(name, booked.circle) as Source), scope },
    // The fast path a tally and offers use: only the extension the scope
    // names, `project-timesheet`, which read.ts's comment on `rows` says
    // a scope's condition may test even though nothing else asks after it.
    lean: { ...(source(name, booked.circle, need(['project_id'])) as Source), scope },
    // What a fast path must never do: skip the extension the scope's own
    // condition reads. Kept here only to show it breaks, never a path
    // calls.ts takes.
    wrong: { ...(source(name, booked.circle, new Set<string>()) as Source), scope },
  }
  const ids = async (s: Source) => (await page(db, s, { where: [] })).map((r) => r.id).sort()
  const [full, lean, wrong] = await Promise.all([ids(sources.full), ids(sources.lean), ids(sources.wrong)])
  assert.ok(full.length > 0, 'the booked project has entries the lensed reader sees')
  assert.deepEqual(lean, full, 'the extension the scope names is still joined: the fast path reads the same rows as the full one')
  assert.notDeepEqual(wrong, full, 'the extension dropped, the scope reads a missing field as none, and keeps nothing: never a path that fast path takes')
  assert.deepEqual(await counts(db, sources.lean, [{ where: [] }]), await counts(db, sources.full, [{ where: [] }]), 'and so do its counts')
})

test('Related\'s jumps, the actual caller: a project\'s Timesheets jump, through project_id, matches the full, unpruned tally, lensed', takes('projects', 'timesheets'), async () => {
  const db = await as(julien)
  const booked = (await su.query<{ project: string; circle: string }>('SELECT b.project, e.circle FROM project_timesheet.booking b JOIN timesheet.entry e ON e.id = b.entry LIMIT 1')).rows[0]
  assert.ok(booked?.project, 'Lanterne books at least one time entry to a project')
  const who = reading(julien, booked.circle)
  const found = (await item.run(db, { name: 'projects', id: booked.project, search: '' }, who)) as { jumps: { collection: string; count: number }[] }
  const jump = found.jumps.find((j) => j.collection === 'timesheets')
  // The full, unpruned tally over the same lensed rows, the exact where
  // `jumps` itself builds from the column naming the record.
  const full = (
    await tallied(db, [{ key: 'timesheets', s: source('timesheets', booked.circle) as Source, where: [{ field: 'project_id', is: [booked.project] }] }])
  ).timesheets
  assert.ok(full > 0, 'the booked project has timesheets the lensed reader sees')
  assert.ok(jump, 'the project\'s page jumps to its Timesheets')
  assert.equal(jump?.count, full, 'jumps(), the real caller, counts exactly what the full, unpruned tally does')
})

test('offers, the actual caller: a scope on an extension field, including an empty value, matches the full, unpruned join', takes('timesheets', 'projects'), async () => {
  const db = await as(julien)
  const booked = (await su.query<{ project: string; circle: string }>('SELECT b.project, e.circle FROM project_timesheet.booking b JOIN timesheet.entry e ON e.id = b.entry LIMIT 1')).rows[0]
  assert.ok(booked?.project, 'Lanterne books at least one time entry to a project')
  const who = reading(julien, booked.circle)
  // An empty value: a row with no project at all satisfies `is: ['']`
  // too, as `condition()` reads a missing field as the empty text; the
  // case that would overcount every row, not undercount, if the
  // extension the scope reads were dropped instead of kept.
  const scope: Condition[] = [{ field: 'project_id', is: [''] }]
  const got = (await offers.run(db, { name: 'timesheets', search: '' }, who, scope)) as Record<string, string[]>
  // The full, unpruned equivalent: offers' own `few` (every field but an
  // enum or a date) and `keep` (the view's own, none asked in the
  // address), over every extension joined, scoped the same way.
  const few = fields(columns('timesheets'))
    .filter((f) => f.type !== 'enum' && f.type !== 'date')
    .map((f) => f.key)
  const oracle = await read(db, { ...(source('timesheets', booked.circle) as Source), scope }, { few: { keys: few, most: limits.values, keep: { where: [] } } })
  assert.deepEqual(got, oracle.values, 'offers(), the real caller, reads exactly the values the full, unpruned join does, even for an empty-value scope')
})

test('needing() fails closed: a field the registry cannot place needs every extension, never none', core, async () => {
  const name = 'timesheets'
  const all = new Set(extending(name))
  assert.ok(all.size > 0, 'timesheets has at least one extension')
  assert.deepEqual(needing(name, ['not-a-real-field']), all, 'a key naming none of them it knows needs every extension, as a field an extension reads without a declared column would')
  assert.deepEqual(needing(name, []), new Set(), 'no field at all needs no extension')
  const known = Object.entries(providing(name)).find(([, slice]) => slice)
  assert.ok(known, 'timesheets has at least one extension-provided field, declared in its columns')
  assert.deepEqual(needing(name, [known?.[0] ?? '']), new Set([known?.[1]]), 'a field the registry does place needs only its own extension, never every one')
})

test('each badge, status and date column\'s key holds what the column shows, as conditions and boards read it', async () => {
  const db = await as(julien)
  let checked = 0
  for (const name of collections) {
    const shown = columns(name).filter((c) => c.kind === 'badge' || c.kind === 'status' || c.kind === 'date')
    for (const row of await page(db, source(name) as Source, { where: [] })) {
      for (const c of shown) {
        const held = (row as Record<string, unknown>)[c.key]
        assert.equal(String(held ?? ''), String(c.value(row) ?? ''), `${name} ${row.id}: ${c.key}`)
        checked++
      }
    }
  }
  assert.ok(!walk.whole || checked > 1000, `${checked} values checked`)
})

test('every collection orders by each of its fields either way in SQL, money and numbers by their amount, dates by their day, a row with none last', async () => {
  const db = await as(julien)
  let checked = 0
  for (const name of collections) {
    const from = source(name) as Source
    for (const f of fields(columns(name))) {
      for (const dir of ['asc', 'desc'] as const) {
        const rows = (await page(db, from, { where: [], sort: { field: f.key, dir } })) as Record<string, unknown>[]
        if (f.type !== 'money' && f.type !== 'number' && f.type !== 'date') {
          continue
        }
        const held = rows.map((r) => (r[f.key] === undefined || r[f.key] === null || r[f.key] === '' ? null : r[f.key]))
        const none = held.indexOf(null)
        assert.ok(none < 0 || held.slice(none).every((v) => v === null), `${name} by ${f.key}, ${dir}: a row with none is last`)
        const vs = held.filter((v) => v !== null)
        for (let i = 1; i < vs.length; i++) {
          const [a, b] = dir === 'asc' ? [vs[i - 1], vs[i]] : [vs[i], vs[i - 1]]
          assert.ok(f.type === 'date' ? String(a) <= String(b) : Number(a) <= Number(b), `${name} by ${f.key}, ${dir}: ${a} before ${b}`)
          checked++
        }
      }
    }
  }
  assert.ok(!walk.whole || checked > 1000, `${checked} pairs checked`)
})

test('every row carries when and by whom it was created and last updated, from the log, and a reader hidden a row is shown none of it', takes('contacts'), async () => {
  // Camille adds a contact on the 24th and Julien updates it on the 25th.
  const on = async (date: string) => {
    await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
    await app.end()
    app = new pg.Client({ user: 'cella_app' })
    await app.connect()
  }
  const writing = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
  const settled = (out: { state: string; reason?: string }) => assert.equal(out.state, 'settled', out.reason)
  settled(await add({ id: 'dated-atelier', kind: 'company', name: 'Atelier Daté' }, writing(camille)))
  await on('2026-10-25')
  settled(await update({ id: 'dated-atelier', fields: { tags: ['met at the fair'] } }, writing(julien)))
  // and tags Clairval, a contact the founding carried in, that day
  settled(await update({ id: 'clairval', fields: { tags: ['met at the fair'] } }, writing(julien)))
  await on('2026-10-24')

  const contacts = source('contacts') as Source
  const db = await as(julien)
  const [row] = (await page(db, contacts, { where: [], q: { text: 'Atelier Daté', keys: ['name'] } })) as Record<string, unknown>[]
  assert.equal(row?.id, 'dated-atelier')
  assert.deepEqual(
    { created: row.created, created_by: row.created_by, updated: row.updated, updated_by: row.updated_by },
    { created: '2026-10-24', created_by: camille, updated: '2026-10-25', updated_by: julien },
    'the first entry about the row and the latest, their dates and actors',
  )
  assert.ok(!['authored', 'imported_by', 'imported'].some((k) => k in row), "how an imported record's author is known, and who imported it, are its page's, never a row's")
  assert.deepEqual(
    await made(db, ['dated-atelier']),
    { 'dated-atelier': { created: '2026-10-24', created_by: camille, updated: '2026-10-25', updated_by: julien, authored: null, imported_by: null, imported: null } },
    'a record a write made names no importer',
  )
  assert.deepEqual((await page(db, contacts, { where: [{ field: 'created_by', is: [camille] }, { field: 'updated', from: '2026-10-25', to: '2026-10-25' }] })).map((r) => r.id).sort(), ['clairval', 'dated-atelier'], 'a condition reads them as any field, Clairval made by its founder, Camille')
  const scoped: Source = { ...contacts, scope: [{ field: 'created_by', is: [camille] }] }
  const theirs = (await page(db, scoped, { where: [] })) as Record<string, unknown>[]
  assert.ok(theirs.some((r) => r.id === 'dated-atelier') && theirs.every((r) => r.created_by === camille), 'a scope reads them as any condition, though nothing else asks after them')
  assert.deepEqual(await counts(db, scoped, [{ where: [] }]), [theirs.length], 'and so do its counts')
  assert.ok((await values(db, contacts, ['updated_by'])).updated_by.includes(julien), 'and so do the values')
  const board = await read(db, contacts, { keep: { where: [] }, lanes: { by: ['updated_by'], limit: 100 } })
  const lane = Number((board.cells as Record<string, unknown>)[julien])
  assert.ok(lane >= 2 && board.rows.filter((r) => (r as Record<string, unknown>).updated_by === julien).length === lane, 'and so do a board\'s lanes, each row in the lane of its own')
  const sorted = (await page(db, contacts, { where: [], sort: { field: 'updated', dir: 'asc' } })).slice(0, 2).map((r) => r.id).sort()
  // The scenario's clock stands before the day its template was founded,
  // so the two it updated sort before the rows only the founding dates.
  assert.deepEqual(sorted, ['clairval', 'dated-atelier'], 'and a sort, by the day each was last updated')
  // The founding carried every other contact in, as an import whose
  // author and date are unknown: it is each one's origin entry.
  const [founding] = (await su.query<{ date: string; actor: string }>(`SELECT to_char(date, 'YYYY-MM-DD') AS date, actor FROM cella.log WHERE n = 1`)).rows
  const clairval = (await page(db, contacts, { where: [] })).find((r) => r.id === 'clairval') as Record<string, unknown>
  assert.deepEqual(
    [clairval?.created, clairval?.created_by, clairval?.updated, clairval?.updated_by],
    [founding.date, founding.actor, '2026-10-25', julien],
    'a row the founding carried, which a later entry names, was created by the founding, the founder who brought it in, and updated since',
  )
  assert.deepEqual(
    await made(db, ['clairval']),
    { clairval: { created: founding.date, created_by: founding.actor, updated: '2026-10-25', updated_by: julien, authored: 'unknown', imported_by: founding.actor, imported: founding.date } },
    'its original author unknown, the founder who signed the founding imported it that day',
  )
  const seeded = (await page(db, contacts, { where: [] })).find((r) => r.id !== 'dated-atelier' && r.id !== 'clairval') as Record<string, unknown>
  assert.deepEqual(
    [seeded.created, seeded.created_by, seeded.updated, seeded.updated_by],
    [founding.date, founding.actor, founding.date, founding.actor],
    'a row the founding carried, which no later entry names, has the founding as its first and its latest',
  )

  const tasks = await page(db, source('tasks') as Source, { where: [] })
  assert.ok(tasks.length && tasks.every((t) => typeof (t as Record<string, unknown>).created === 'string'), 'a task\'s own created is its own')

  // Someone with no mandate reads no contact, and so no date of one.
  const nobody = await as('nobody@reads.example')
  assert.deepEqual(await page(nobody, contacts, { where: [] }), [], 'no row')
  assert.deepEqual(await values(nobody, contacts, ['created', 'created_by', 'updated', 'updated_by']), { created: [], created_by: [], updated: [], updated_by: [] }, 'no date and no actor')
  assert.deepEqual(await counts(nobody, contacts, [{ where: [{ field: 'created_by', is: [camille] }] }]), [0])
})

// What `cella.made` gave before it looked each id up by itself: one read
// of the whole log, every id an entry names or carries joined to those
// asked.
const wholeLog = `
  WITH a AS (
    SELECT x.id, min(l.n) AS first, max(l.n) AS last
    FROM cella.log l CROSS JOIN LATERAL unnest(cella.about(l.op, l.form) || cella.carries(l.form)) x(id)
    JOIN (SELECT DISTINCT i FROM unnest($1::text[]) i) i ON i.i = x.id
    WHERE l.settled
    GROUP BY x.id
  )
  SELECT a.id, f.date AS created, f.actor AS created_by, u.date AS updated, u.actor AS updated_by
  FROM a JOIN cella.log f ON f.n = a.first JOIN cella.log u ON u.n = a.last
  ORDER BY a.id`

test('cella.made gives each id the rows one read of the whole log gives it, for ids no entry, one entry and many entries name', core, async () => {
  const made = async (ids: (string | null)[]) => (await su.query('SELECT id, created, created_by, updated, updated_by FROM cella.made($1::text[]) ORDER BY id', [ids])).rows
  const whole = async (ids: (string | null)[]) => (await su.query(wholeLog, [ids])).rows
  // Every id a settled entry names or carries, by how many entries name
  // it, an entry carrying it once however many of its rows share the id.
  const named = (
    await su.query<{ id: string; entries: number }>(
      `SELECT x.id, count(*)::int AS entries FROM cella.log l CROSS JOIN LATERAL unnest(cella.about(l.op, l.form) || ARRAY(SELECT DISTINCT unnest(cella.carries(l.form)))) x(id) WHERE l.settled GROUP BY x.id`,
    )
  ).rows
  const one = named.filter((r) => r.entries === 1).map((r) => r.id)
  const many = named.filter((r) => r.entries > 2).sort((a, b) => b.entries - a.entries).map((r) => r.id)
  assert.ok(one.length && many.length, `the log names ids once and many times: ${one.length} once, ${many.length} more than twice`)
  const none = ['no-entry-names-this', 'nor-this']
  for (const [what, ids] of [
    ['no entry', none],
    ['one entry', one.slice(0, 5)],
    ['many entries', many.slice(0, 5)],
    ['carried in by the founding, and made since', ['clairval', 'dated-atelier']],
    ['repeated, null and mixed', [one[0], one[0], null, many[0], none[0], many[0], 'clairval']],
  ] as const) {
    const rows = await made([...ids])
    assert.deepEqual(rows, await whole([...ids]), `${what}: the same rows`)
    assert.equal(rows.length, new Set(ids.filter((i) => i !== null && !none.includes(i))).size, `${what}: a row for each distinct id an entry names, none for the rest`)
  }
  const [top] = await made([many[0]])
  const [{ first, last }] = (
    await su.query(`SELECT min(n) AS first, max(n) AS last FROM cella.log l WHERE (cella.about(l.op, l.form) || cella.carries(l.form)) @> ARRAY[$1] AND l.settled`, [many[0]])
  ).rows
  const at = async (n: string) => (await su.query('SELECT date, actor FROM cella.log WHERE n = $1', [n])).rows[0]
  assert.deepEqual([top.updated, top.updated_by], Object.values(await at(last)), 'the latest is the highest numbered settled entry about it')
  assert.ok(top.created !== null, 'many[0] has an origin entry, as every record does')
  assert.deepEqual([top.created, top.created_by], Object.values(await at(first)), 'and the first the lowest')
  // Every id the log names, and as many it does not, at once, more than
  // the thousand the index once looked up together.
  const all = [...named.map((r) => r.id), ...Array.from({ length: 1000 }, (_, i) => `unnamed-${i}`)]
  assert.deepEqual(await made(all), await whole(all), `all ${named.length} named ids and a thousand unnamed: the same rows`)
  assert.deepEqual(await made([]), [], 'no id, no row')
})

test('a page of fifty thousand time entries is read in SQL: a hundred rows drawn, more in the address, the filter and the counts on the server', takes('timesheets'), async () => {
  // Fifty thousand entries of Camille's in October, a day's quarter hours.
  await su.query(
    `INSERT INTO timesheet.entry (member, day, minutes, billable, note)
     SELECT $1, date '2026-10-01' + (i % 23), 15, i % 3 <> 0, 'load ' || i FROM generate_series(1, 50000) i`,
    [camille],
  )
  // Fifty thousand rows in one statement leave the planner's stats on
  // `timesheet.entry` stale until autovacuum's own analyze gets to it,
  // which can race the read right below: on a loaded host the planner
  // picks a plan sized to the table's old, much smaller count, and that
  // plan's cost explodes against the real one. An explicit analyze, not
  // a guess at autovacuum's timing, keeps the read that follows honest.
  await su.query('ANALYZE timesheet.entry')
  // The table's rows, past its header and the groups' headers.
  const rows = (html: string) => (html.match(/<tr\b(?![^>]*\bgroup\b)/g) ?? []).length - 1
  const started = performance.now()
  const first = await shell.page('/timesheets', julien)
  const took = performance.now() - started
  assert.equal(first.status, 200)
  assert.equal(rows(first.text), 100, 'the table draws a hundred rows')
  assert.match(first.text, /Show 100 more/)
  const all = Number(first.text.match(/title="View All timesheets (\d+)"/)?.[1])
  // Julien is in the assembly, which owns the load, and reads every
  // entry it owns.
  const owned = (await su.query<{ n: number }>(`SELECT count(*)::int AS n FROM timesheet.entry WHERE circle = circle.assembly()`)).rows[0]!.n
  assert.ok(owned >= 50000, 'the assembly owns the load')
  assert.equal(all, owned, `the All tab counts every entry of the assembly's: ${all}`)
  assert.ok(first.text.length < 2_000_000, `the page carries a page of rows, not fifty thousand: ${first.text.length} bytes`)
  console.log(`# /timesheets over ${all} entries: ${Math.round(took)} ms, ${first.text.length} bytes`)

  // The rows read: a page that keeps and orders by no extension's field
  // merges every row once, with the owner's fields alone, and the
  // extensions it shows only into the hundred rows it draws.
  {
    const db = await as(julien)
    const lean = source('timesheets', null, needing('timesheets', [])) as Source
    assert.ok(lean.shown?.length, 'the timesheets page shows an extension it keeps and orders by no field of')
    const { text, values: params } = await composed(db, lean, { keep: { where: [] }, limit: 100 })
    const [{ 'QUERY PLAN': [plan] }] = (await db.query(`EXPLAIN (ANALYZE, VERBOSE, FORMAT JSON) ${text}`, params)).rows
    type Node = { 'Subplan Name'?: string; 'Actual Rows': number; 'Actual Loops': number; Schema?: string; Plans?: Node[] }
    const nodes = (n: Node): Node[] => [n, ...(n.Plans ?? []).flatMap(nodes)]
    const cte = (name: string) => nodes(plan.Plan).find((n) => n['Subplan Name'] === `CTE ${name}`)
    const [every, drawn] = [cte('r'), cte('drawn')]
    assert.ok(every && every['Actual Rows'] >= 50000, `every row is composed once, to be kept and ordered: ${every?.['Actual Rows']}`)
    assert.equal(drawn?.['Actual Rows'], 100, 'a hundred rows are drawn')
    const shownSchemas = new Set(nodes(drawn as Node).map((n) => n.Schema).filter((x) => x && x !== 'timesheet'))
    assert.ok(shownSchemas.size > 0, 'the drawn rows join the shown extension')
    assert.ok(!nodes(every as Node).some((n) => n.Schema && shownSchemas.has(n.Schema)), `no shown extension's table is read to compose every row: ${[...shownSchemas].join(', ')}`)
    // The page's read, every extension joined to every row as it was,
    // beside the shown extensions joined to the drawn rows alone, the
    // best of three each.
    const timed = async (s: Source) => {
      let best = Infinity
      for (let i = 0; i < 3; i++) {
        const t = performance.now()
        await read(db, s, { keep: { where: [] }, limit: 100, counts: [{ where: [] }] })
        best = Math.min(best, performance.now() - t)
      }
      return Math.round(best)
    }
    console.log(`# the timesheets page's read: ${await timed(source('timesheets') as Source)} ms with every extension over every row, ${await timed(lean)} ms with ${lean.shown?.length} shown over the drawn rows alone`)
  }

  const more = await shell.page('/timesheets?n=250', julien)
  assert.equal(rows(more.text), 250, 'the address asks for more')

  // A sort orders all fifty thousand before the page is cut: the next
  // hundred continue the first.
  const db = await as(julien)
  // Read as the page reads them, in the assembly Julien is in.
  const ag = (await su.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0]!.id
  const entries = source('timesheets', ag) as Source
  for (const sort of [{ field: 'hours', dir: 'desc' }, { field: 'day', dir: 'asc' }] as Sort[]) {
    const [one, two] = [await page(db, entries, { where: [], sort }, 100), await page(db, entries, { where: [], sort }, 100, 100)]
    const held = (r: { id: string } | undefined) => (r as Record<string, number | string> | undefined)?.[sort.field] ?? ''
    const ends = [held(one[0]), held(one.at(-1)), held(two[0])]
    assert.ok(sort.dir === 'desc' ? ends[0] >= ends[1] && ends[1] >= ends[2] : ends[0] <= ends[1] && ends[1] <= ends[2], `${sort.field}, ${sort.dir}: ${ends.join(', ')}`)
  }
  // Grouped, all fifty thousand are read group by group before the page
  // is cut: the second hundred continue the first's group, under its
  // header once, and each group's count is its whole.
  const group = { field: 'billable', values: ['internal'] }
  const grouped = await read(db, entries, { keep: { where: [], group }, limit: 100, offset: 100 })
  assert.ok(
    grouped.rows.every((r) => (r as Record<string, unknown>).billable === 'internal'),
    'the given value first, across the page boundary',
  )
  assert.ok((grouped.groups.internal ?? 0) >= 16666 && (grouped.groups.billable ?? 0) >= 33333, `each group counted whole: ${JSON.stringify(grouped.groups)}`)
  // In the read's own order, so the groups run from billable.
  const byKind = await shell.page('/timesheets?by=billable&sort=', julien)
  assert.equal((byKind.text.match(/<tr class="group/g) ?? []).length, 1, 'a page within one group heads it once')
  assert.match(byKind.text, new RegExp(`>${grouped.groups.billable}</span>`), 'its header counts the whole group')

  const sorted = await shell.page('/timesheets?sort=-day', julien)
  assert.match(sorted.text, /aria-sort="descending"[^>]*>(?:(?!<\/th>)[\s\S])*Day/, 'the Day header says the rows are sorted by it, descending')
  assert.equal(rows(sorted.text), 100, 'a sorted view draws a page')

  const filtered = await shell.page('/timesheets?q=load%2049999', julien)
  assert.equal(rows(filtered.text), 1, 'the text filter keeps the one entry in SQL')
  assert.match(filtered.text, /1 of \d+ · “load 49999”/)

  const unbillable = encodeURIComponent(JSON.stringify([[{ field: 'billable', is: ['internal'] }], [{ field: 'nothing', is: ['x'] }]]))
  const tallies = (await shell.json(`/timesheets?where=${unbillable}`, julien)) as (number | null)[]
  assert.ok(typeof tallies[0] === 'number' && tallies[0] >= 16666, `a viewer's own view is counted on the server: ${tallies[0]}`)
  assert.equal(tallies[1], null, 'a view naming no field of the collection counts nothing')
  // The load goes again, with the month it opened, so the log folds into
  // the state the scenario leaves.
  await su.query(`DELETE FROM timesheet.entry WHERE member = $1 AND note LIKE 'load %'`, [camille])
  await su.query(
    `DELETE FROM timesheet.period p WHERE p.member = $1 AND p.month = '2026-10' AND p.submitted IS NULL
       AND NOT EXISTS (SELECT FROM timesheet.entry e WHERE e.member = p.member AND e.circle = p.circle AND timesheet.month_of(e.day) = p.month)`,
    [camille],
  )
})
