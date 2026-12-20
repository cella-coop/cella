// The port's release check alone, on a catalog of its own: reports over
// counted views compiled and run on DuckDB in memory, the views' rows
// written there as tables. A cell drawing on two feats' contributions is
// withheld at the stricter feat's floor, counted on its own
// contributors; a special part stays withheld at its floor under a rule
// that removes every floor, and so does a cell holding a part of someone
// outside the electorate of the motion that adopted it, until they opt
// in; two cells of related views whose difference
// is one person are not both released; and contributions declaring no
// floor, or drawing on a view the catalog lacks, are refused. Run by
// `cella test slice analytics`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { DuckDBInstance, type DuckDBConnection } from '@duckdb/node-api'
import { check, compile } from '../shared/models/check.ts'
import type { Catalog, Disclosure, Report, Rule } from '../shared/models/report.ts'

const int = { type: 'bigint', personal: false } as const
const key = { type: 'text', personal: false } as const
const person = { type: 'text', personal: true } as const

// Feat a's month of minutes and sick leave, floor 3 people; feat b's
// month of minutes, floor 5; and graft a_b's month of b's minutes by a's
// grouping, floor 3 of its own, drawing on b's.
const catalog: Catalog = {
  'a.totals': { audience: { kind: 'shared', by: ['month'] }, columns: { month: key, minutes: int, sick: int } },
  'a.totals_contributions': {
    audience: { kind: 'contributions', of: 'a.totals', feat: 'a', floor: { contributors: 3, largest: 80, two: 100 }, drawing: [] },
    columns: { month: key, person, circle: key, minutes: int, sick: { ...int, special: true } },
  },
  'b.months': { audience: { kind: 'shared', by: ['month'] }, columns: { month: key, minutes: int } },
  'b.months_contributions': {
    audience: { kind: 'contributions', of: 'b.months', feat: 'b', floor: { contributors: 5, largest: 50, two: 80 }, drawing: [] },
    columns: { month: key, person, circle: key, minutes: int },
  },
  'a_b.months': { audience: { kind: 'shared', by: ['month'] }, columns: { month: key, minutes: int } },
  'a_b.months_contributions': {
    audience: { kind: 'contributions', of: 'a_b.months', feat: 'a', floor: { contributors: 3, largest: 80, two: 100 }, drawing: ['b.months_contributions'] },
    columns: { month: key, person, circle: key, minutes: int },
  },
  // Feat d's month of minutes, and graft d_p's month of them by project,
  // drawing on d's: the same people, floor 5 each.
  'd.months': { audience: { kind: 'shared', by: ['month'] }, columns: { month: key, minutes: int } },
  'd.months_contributions': {
    audience: { kind: 'contributions', of: 'd.months', feat: 'd', floor: { contributors: 5, largest: 50, two: 80 }, drawing: [] },
    columns: { month: key, person, circle: key, minutes: int },
  },
  'd_p.months': { audience: { kind: 'shared', by: ['project', 'month'] }, columns: { project: key, month: key, minutes: int } },
  'd_p.months_contributions': {
    audience: { kind: 'contributions', of: 'd_p.months', feat: 'd', floor: { contributors: 5, largest: 50, two: 80 }, drawing: ['d.months_contributions'] },
    columns: { project: key, month: key, person, circle: key, minutes: int },
  },
  // Feat e's month of minutes, and graft e_q's month of them by project,
  // drawing on e's but owned by feat q, so a reader's powers over e read
  // e's cells whole and leave q's to the rule: the same hours as d's.
  'e.months': { audience: { kind: 'shared', by: ['month'] }, columns: { month: key, minutes: int } },
  'e.months_contributions': {
    audience: { kind: 'contributions', of: 'e.months', feat: 'e', floor: { contributors: 5, largest: 50, two: 80 }, drawing: [] },
    columns: { month: key, person, circle: key, minutes: int },
  },
  'e_q.months': { audience: { kind: 'shared', by: ['project', 'month'] }, columns: { project: key, month: key, minutes: int } },
  'e_q.months_contributions': {
    audience: { kind: 'contributions', of: 'e_q.months', feat: 'q', floor: { contributors: 5, largest: 50, two: 80 }, drawing: ['e.months_contributions'] },
    columns: { project: key, month: key, person, circle: key, minutes: int },
  },
}

// Each person's part of each month: four equal in January; in February
// two, one of them on sick leave; in March two, neither.
const parts: [string, string, number, number][] = [
  ['2030-01', 'ana', 60, 0],
  ['2030-01', 'ben', 60, 0],
  ['2030-01', 'cas', 60, 0],
  ['2030-01', 'dee', 60, 0],
  ['2030-02', 'ana', 60, 480],
  ['2030-02', 'ben', 60, 0],
  ['2030-03', 'ana', 60, 0],
  ['2030-03', 'ben', 60, 0],
]

// Each person's hour on each project of d's: in January five on x, and
// fay in ops, on no project; in February six on x and on y each.
const people = ['ana', 'ben', 'cas', 'dee', 'eli', 'fay']
const hours: [string, string, string, string][] = [
  ...people.slice(0, 5).map((p) => ['x', '2030-01', p, 'web'] as [string, string, string, string]),
  ['', '2030-01', 'fay', 'ops'],
  ...people.flatMap((p) => [['x', '2030-02', p, 'web'] as [string, string, string, string], ['y', '2030-02', p, 'web'] as [string, string, string, string]]),
]

let instance: DuckDBInstance
let c: DuckDBConnection

before(async () => {
  instance = await DuckDBInstance.create(':memory:')
  c = await instance.connect()
  await c.run("ATTACH ':memory:' AS scope")
  const values = parts.map(([m, p, minutes, sick]) => `('${m}', '${p}', 'web', ${minutes}, ${sick})`).join(', ')
  for (const [schema, view, sick] of [['a', 'totals', true], ['b', 'months', false], ['a_b', 'months', false]] as const) {
    await c.run(`CREATE SCHEMA IF NOT EXISTS scope.${schema}`)
    await c.run(`CREATE TABLE scope.${schema}.${view}_contributions AS SELECT * FROM (VALUES ${values}) v(month, person, circle, minutes, sick)`)
    if (!sick) {
      await c.run(`ALTER TABLE scope.${schema}.${view}_contributions DROP COLUMN sick`)
    }
    await c.run(`CREATE TABLE scope.${schema}.${view} AS SELECT month, ${sick ? 'sum(minutes) AS minutes, sum(sick) AS sick' : 'sum(minutes) AS minutes'} FROM scope.${schema}.${view}_contributions GROUP BY month`)
  }
  const logged = hours.map(([project, m, p, circle]) => `('${project}', '${m}', '${p}', '${circle}', 60)`).join(', ')
  for (const [feat, graft] of [['d', 'd_p'], ['e', 'e_q']]) {
    await c.run(`CREATE SCHEMA scope.${feat}`)
    await c.run(`CREATE SCHEMA scope.${graft}`)
    await c.run(`CREATE TABLE scope.${feat}.months_contributions AS SELECT month, person, circle, sum(minutes) AS minutes FROM (VALUES ${logged}) v(project, month, person, circle, minutes) GROUP BY month, person, circle`)
    await c.run(`CREATE TABLE scope.${graft}.months_contributions AS SELECT * FROM (VALUES ${logged}) v(project, month, person, circle, minutes) WHERE project <> ''`)
    await c.run(`CREATE TABLE scope.${feat}.months AS SELECT month, sum(minutes) AS minutes FROM scope.${feat}.months_contributions GROUP BY month`)
    await c.run(`CREATE TABLE scope.${graft}.months AS SELECT project, month, sum(minutes) AS minutes FROM scope.${graft}.months_contributions GROUP BY project, month`)
  }
})

after(() => {
  c?.closeSync()
  instance?.closeSync()
})

// The months of `view` a reader in no cell reads under `rule`, those
// `floored` keeping each floor on their own figures, and how
// many it withheld.
async function months(view: string, rule: Rule | null, floored?: string[]): Promise<{ months: string[]; withheld: number }> {
  const report: Report = {
    from: { m: view },
    fields: ['m.month'],
    order: ['m.month'],
    reader: { person: 'eve', circles: {}, opens: { a: [], b: [] }, disclosure: rule, floored },
  }
  const { sql, withheld } = compile(report, catalog)
  const rows = (await c.runAndReadAll(sql)).getRowObjectsJson() as { 'm.month': string }[]
  const [w] = (await c.runAndReadAll(withheld as string)).getRowObjectsJson() as { n: string | number }[]
  return { months: rows.map((r) => r['m.month']), withheld: Number(w.n) }
}

const floors: Rule = { every: null, views: {} }
const none: Disclosure = { contributors: 1, largest: 100, two: 100 }

test("a cell drawing on two feats' contributions is withheld at the stricter feat's floor, counted on its own contributors", async () => {
  // January's four people pass a's floor of three, and fail b's five.
  assert.deepEqual((await months('a.totals', floors)).months.includes('2030-01'), true, "four people pass a's own floor")
  assert.deepEqual((await months('b.months', floors)).months, [], "and fail b's")
  const drawn = await months('a_b.months', floors)
  assert.equal(drawn.months.includes('2030-01'), false, "the graft's cell, drawing on b's, is held at b's floor")
  assert.equal(drawn.withheld, 3)
  // A rule loosening the graft's own view alone leaves b's floor binding;
  // one loosening both releases it.
  const graft = { contributors: 2, largest: 100, two: 100 }
  assert.equal((await months('a_b.months', { every: null, views: { 'a_b.months': graft } })).months.includes('2030-01'), false, "loosening the graft alone keeps b's")
  const both = await months('a_b.months', { every: null, views: { 'a_b.months': graft, 'b.months': { contributors: 4, largest: 50, two: 80 } } })
  assert.deepEqual(both.months, ['2030-01'], 'loosening both releases the four, and no cell of two')
  // The values for every view count for each input the rule names none
  // for, and no rule shares none.
  assert.deepEqual((await months('a_b.months', { every: { contributors: 2, largest: 100, two: 100 }, views: {} })).months, ['2030-01', '2030-02', '2030-03'])
  assert.deepEqual((await months('a_b.months', null)).months, [], 'no rule, no cell')
})

test('a special part stays withheld at its floor under a rule that removes every floor', async () => {
  const removed = await months('a.totals', { every: none, views: {} })
  assert.deepEqual(removed.months, ['2030-01', '2030-03'], "February's sick leave, two people's, stays withheld; March's, with none, reads")
  assert.equal(removed.withheld, 1)
  const named = await months('a.totals', { every: null, views: { 'a.totals': none } })
  assert.deepEqual(named.months, ['2030-01', '2030-03'], "and so under a rule naming the view's own")
  assert.deepEqual((await months('b.months', { every: none, views: {} })).months, ['2030-01', '2030-02', '2030-03'], 'a view with no special part is released whole')
})

test("a cell holding a part of someone outside the rule's electorate stays at its floor until they opt in", async () => {
  // Cas, who had no vote on the rule, is in January's four alone: under
  // a rule that removes every floor, January is held at b's five, and
  // February's and March's two voters follow the rule.
  const removed: Rule = { every: none, views: {} }
  const floored = await months('b.months', removed, ['cas'])
  assert.deepEqual(floored.months, ['2030-02', '2030-03'], "the month holding cas's part stays withheld at its floor")
  assert.equal(floored.withheld, 1)
  assert.deepEqual((await months('b.months', removed, ['eli'])).months, ['2030-01', '2030-02', '2030-03'], 'someone floored in no cell withholds none')
  assert.deepEqual((await months('b.months', removed, [])).months, ['2030-01', '2030-02', '2030-03'], 'once cas opts in, it reads')
  // Each measure is held, so is a's minutes in January beside its sick
  // leave, at the stricter of the rule's values and the floor: four pass
  // a's three.
  assert.deepEqual((await months('a.totals', removed, ['cas'])).months, ['2030-01', '2030-03'], "four people pass a's own floor of three")
  // The difference of two related cells is held at the floors where
  // either holds a part of someone floored: January less x's January is
  // fay's hour, so x's January is withheld once fay is floored.
  assert.deepEqual((await cells('d_p.months', {}, removed)).cells, ['x 2030-01', 'x 2030-02', 'y 2030-02'], 'under the rule, every cell reads')
  const fays = await cells('d_p.months', {}, removed, ['fay'])
  assert.deepEqual(fays.cells, ['x 2030-02', 'y 2030-02'], "x's January, the month less fay's hour, is withheld")
  assert.equal(fays.withheld, 1)
})

// The cells of a feat's or its graft's months a reader reads, those of
// `opens` their own, under `rule`, the floors where none is given, those
// `floored` keeping each floor on their own figures, and how many it
// withheld.
async function cells(view: string, opens: Record<string, string[]> = {}, rule: Rule | null = floors, floored?: string[]): Promise<{ cells: string[]; withheld: number }> {
  const project = view.includes('_')
  const report: Report = {
    from: { m: view },
    fields: project ? ['m.project', 'm.month'] : ['m.month'],
    order: project ? ['m.project', 'm.month'] : ['m.month'],
    reader: { person: 'eve', circles: {}, opens, disclosure: rule, floored },
  }
  const { sql, withheld } = compile(report, catalog)
  const rows = (await c.runAndReadAll(sql)).getRowObjectsJson() as Record<string, string>[]
  const [w] = (await c.runAndReadAll(withheld as string)).getRowObjectsJson() as { n: string | number }[]
  return { cells: rows.map((r) => (project ? `${r['m.project']} ${r['m.month']}` : r['m.month'])), withheld: Number(w.n) }
}

test('two cells of related views whose difference is one person are not both released', async () => {
  // January's six pass, and x's five; the month less x is fay's hour, so
  // x's January, the smaller, is withheld, read with the month or apart.
  // February's month less either project is six people's hours, and all
  // three cells read.
  assert.deepEqual((await cells('d.months')).cells, ['2030-01', '2030-02'], 'the larger cell reads')
  const projects = await cells('d_p.months')
  assert.deepEqual(projects.cells, ['x 2030-02', 'y 2030-02'], "x's January, the month less one person, is withheld")
  assert.equal(projects.withheld, 1)
  const report: Report = {
    from: { m: 'd.months', p: 'd_p.months' },
    join: [['p.month', 'm.month']],
    outer: ['p'],
    fields: ['m.month', 'p.project'],
    order: ['m.month', 'p.project'],
    reader: { person: 'eve', circles: {}, opens: { d: [] }, disclosure: floors },
  }
  const both = compile(report, catalog)
  const rows = (await c.runAndReadAll(both.sql)).getRowObjectsJson() as Record<string, string | null>[]
  assert.deepEqual(rows.map((r) => `${r['m.month']} ${r['p.project']}`), ['2030-01 null', '2030-02 x', '2030-02 y'], 'and so in one run reading both')
  // A reader whose powers read x's January reads it whole, so the month,
  // which less it is fay's hour, is withheld from them instead.
  assert.deepEqual((await cells('d_p.months', { d: ['web'] })).cells, ['x 2030-01', 'x 2030-02', 'y 2030-02'], 'their own cell reads')
  const larger = await cells('d.months', { d: ['web'] })
  assert.deepEqual(larger.cells, ['2030-02'], 'and the month it differences is withheld')
  assert.equal(larger.withheld, 1)
})

test("a smaller shared cell is withheld by its difference from a larger cell the reader reads whole", async () => {
  // The reader's powers over e read every hour of e's January, fay's in
  // ops among them, and none of q's: the month is theirs, exact, and x's
  // January only the rule's. The month less x is fay's hour, so x's
  // January is withheld, and the month, theirs, never is.
  const opens = { e: ['web', 'ops'], q: [] }
  assert.deepEqual((await cells('e.months', opens)).cells, ['2030-01', '2030-02'], 'their own month reads exact')
  const projects = await cells('e_q.months', opens)
  assert.deepEqual(projects.cells, ['x 2030-02', 'y 2030-02'], "x's January, their month less one person, is withheld")
  assert.equal(projects.withheld, 1)
  // Powers over q too make x's January theirs, and both cells read.
  assert.deepEqual((await cells('e_q.months', { ...opens, q: ['web'] })).cells, ['x 2030-01', 'x 2030-02', 'y 2030-02'], 'two cells of their own need no check')
})

test('contributions declaring no floor, or drawing on a view the catalog lacks, are refused', () => {
  const report: Report = { from: { m: 'a_b.months' }, fields: ['m.month'], reader: { person: null, circles: {}, opens: { a: [] }, disclosure: floors } }
  const bare: Catalog = { ...catalog, 'a_b.months_contributions': { ...catalog['a_b.months_contributions'], audience: { kind: 'contributions', of: 'a_b.months', feat: 'a', floor: null, drawing: [] } } }
  assert.match(check(report, bare).join('; '), /its contributions, a_b\.months_contributions, declare no floor/)
  const lost: Catalog = { ...catalog, 'a_b.months_contributions': { ...catalog['a_b.months_contributions'], audience: { kind: 'contributions', of: 'a_b.months', feat: 'a', floor: none, drawing: ['c.months_contributions'] } } }
  assert.match(check(report, lost).join('; '), /draw on c\.months_contributions, which is no contributions view the slices publish/)
  assert.match(check({ ...report, reader: { ...report.reader!, disclosure: { every: null, views: { 'a_b.months': { contributors: 0, largest: 50, two: 80 } } } } }, catalog).join('; '), /open books' disclosure values are not given/)
})
