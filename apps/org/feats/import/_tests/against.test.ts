// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows as a stand-in connection
// answers them and a replay of its own, names each run the two hold
// unlike, one on one side alone or a column changed, a line's among
// them, and finds none where they agree. Run by `cella test slice import`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const run = (id: string, entry: number): Evolved => ({
  id, kind: 'projects', name: 'projects.csv', actor: 'sacha@against.example', day: '2041-02-03', dry: false, settled: 1, refused: 0,
  lines: [{ line: 2, label: 'site', op: 'project:project:create', state: 'settled', entry }],
})
const replayed = () => new Map([run('im-0001', 7), run('im-0002', 9)].map((r) => [r.id, r]))

// The fold that replay is equal to: each run's row, its lines' keys in
// the order the database keeps them, not evolve's.
const rows = () =>
  [...replayed().values()].map((r) => ({ ...r, lines: r.lines.map(({ entry, ...l }) => ({ entry, ...l })) }) as Record<string, unknown> & { id: string })

// A connection answering `against`'s read with `held`.
const folded = (held: Record<string, unknown>[]): Db => ({
  query: async <R>() => ({ rows: held as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('a run the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('im-0002')
  assert.deepEqual(await against(folded(rows()), state), ['im-0002: folded, and evolved from no entry'])
})

test('a run the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'im-0002')), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^im-0002: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one run, or a line of it, is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'im-0001' ? { ...r, dry: true } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^im-0001: evolved .*"dry":false.*, folded .*"dry":true/)
  const line = rows().map((r) => (r.id === 'im-0002' ? { ...r, lines: [{ ...(r.lines as object[])[0], entry: 10 }] } : r))
  const lined = await against(folded(line), replayed())
  assert.equal(lined.length, 1)
  assert.match(lined[0], /^im-0002: evolved .*"entry":9.*, folded .*"entry":10/)
})
