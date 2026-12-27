// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows as a stand-in connection
// answers them and a replay of its own, names each report the two hold
// unlike, one on one side alone or a column changed, its definition's
// among them, and finds none where they agree. Run by `cella test slice
// report`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const report = (id: string, minutes: string): Evolved => ({
  id, title: 'Hours', caption: '', definition: { from: { 'timesheet.entries': {}, 'timesheet.people': {} }, fields: ['month'], measures: { minutes, entries: 'count' }, columns: ['month', 'minutes', 'entries'] }, owner: 'sacha@against.example', saved: '2041-02-03',
})
const replayed = () => new Map([report('hours', 'sum'), report('peak', 'max')].map((r) => [r.id, r]))

// The same value with every object's keys, nested ones too, in reverse
// order, as jsonb may hand them back in an order other than evolve's.
const reversed = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(reversed)
    : v !== null && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).reverse().map((k) => [k, reversed((v as Record<string, unknown>)[k])]))
      : v

// The fold that replay is equal to: each report's row, its definition's
// keys in the order jsonb keeps them, not evolve's.
const rows = () =>
  [...replayed().values()].map((r) => ({ ...r, definition: reversed(r.definition) }) as Record<string, unknown> & { id: string })

// A connection answering `against`'s read with `held`.
const folded = (held: Record<string, unknown>[]): Db => ({
  query: async <R>() => ({ rows: held as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('a report the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('peak')
  assert.deepEqual(await against(folded(rows()), state), ['peak: folded, and evolved from no entry'])
})

test('a report the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'peak')), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^peak: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one report, or its definition, is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'hours' ? { ...r, title: 'Hours worked' } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^hours: evolved .*"title":"Hours".*, folded .*"title":"Hours worked"/)
  const defined = rows().map((r) => (r.id === 'peak' ? { ...r, definition: { ...(r.definition as object), measures: { minutes: 'min' } } } : r))
  const redefined = await against(folded(defined), replayed())
  assert.equal(redefined.length, 1)
  assert.match(redefined[0], /^peak: evolved .*"minutes":"max".*, folded .*"minutes":"min"/)
})

test('a definition whose columns come in another order is named, since an array keeps its order through jsonb', async () => {
  const reordered = rows().map((r) => (r.id === 'hours' ? { ...r, definition: { ...(r.definition as object), columns: ['month', 'entries', 'minutes'] } } : r))
  const differ = await against(folded(reordered), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^hours: evolved .*"columns":\["month","minutes","entries"\].*, folded .*"columns":\["month","entries","minutes"\]/)
})
