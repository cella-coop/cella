// The port's release check alone, on a catalog of its own: reports over
// counted views compiled and run on DuckDB in memory, the views' rows
// written there as tables. A cell drawing on two feats' contributions is
// withheld at the stricter feat's floor, counted on its own
// contributors; a special part stays withheld at its floor under a rule
// that removes every floor; and contributions declaring no floor, or
// drawing on a view the catalog lacks, are refused. Run by `cella test
// slice analytics`.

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
})

after(() => {
  c?.closeSync()
  instance?.closeSync()
})

// The months of `view` a reader in no cell reads under `rule`, and how
// many it withheld.
async function months(view: string, rule: Rule | null): Promise<{ months: string[]; withheld: number }> {
  const report: Report = {
    from: { m: view },
    fields: ['m.month'],
    order: ['m.month'],
    reader: { person: 'eve', circles: {}, opens: { a: [], b: [] }, disclosure: rule },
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

test('contributions declaring no floor, or drawing on a view the catalog lacks, are refused', () => {
  const report: Report = { from: { m: 'a_b.months' }, fields: ['m.month'], reader: { person: null, circles: {}, opens: { a: [] }, disclosure: floors } }
  const bare: Catalog = { ...catalog, 'a_b.months_contributions': { ...catalog['a_b.months_contributions'], audience: { kind: 'contributions', of: 'a_b.months', feat: 'a', floor: null, drawing: [] } } }
  assert.match(check(report, bare).join('; '), /its contributions, a_b\.months_contributions, declare no floor/)
  const lost: Catalog = { ...catalog, 'a_b.months_contributions': { ...catalog['a_b.months_contributions'], audience: { kind: 'contributions', of: 'a_b.months', feat: 'a', floor: none, drawing: ['c.months_contributions'] } } }
  assert.match(check(report, lost).join('; '), /draw on c\.months_contributions, which is no contributions view the slices publish/)
  assert.match(check({ ...report, reader: { ...report.reader!, disclosure: { every: null, views: { 'a_b.months': { contributors: 0, largest: 50, two: 80 } } } } }, catalog).join('; '), /open books' disclosure values are not given/)
})
