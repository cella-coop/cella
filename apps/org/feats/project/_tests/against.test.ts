// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows as a stand-in connection
// answers them and a replay of its own, names each project or milestone
// the two hold unlike, one on one side alone or a column changed, and
// finds none where they agree. Run by `cella test slice project`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const project = (id: string): Evolved => ({
  id, title: 'Shop', circle: 'assembly', summary: 'A shop.', started: '2041-02-03', due: null, currency: 'EUR', budget: 950000,
  archived: null, icon: null,
  milestones: [{ circle: 'assembly', project: id, n: 1, title: 'Design', due: '2041-03-01', completed: null }],
})
const replayed = () => new Map([project('mill'), project('press')].map((p) => [p.id, p]))

// The fold that replay is equal to: each project's row, its budget in
// minor units as `cella.minor` reads it, and each milestone's.
const rows = () => [...replayed().values()].map(({ milestones: _, ...p }) => ({ ...p, budget: String(p.budget) }) as Record<string, unknown>)
const milestones = () => [...replayed().values()].flatMap((p) => p.milestones.map((m) => ({ ...m }) as Record<string, unknown>))

// A connection answering `against`'s reads with `held`, then `marked`.
const folded = (held: Record<string, unknown>[], marked = milestones()): Db => ({
  query: async <R>(sql: string) => ({ rows: (sql.includes('project.milestone') ? marked : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('a project the replay misses is named as folded and evolved from no entry, with its milestones', async () => {
  const state = replayed()
  state.delete('press')
  assert.deepEqual(await against(folded(rows()), state), [
    'press: folded, and evolved from no entry',
    'press milestone 1: folded, and evolved from no entry',
  ])
})

test('a project the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'press'), milestones().filter((m) => m.project !== 'press')), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^press: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^press milestone 1: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one project, or on one milestone, is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'mill' ? { ...r, budget: '100' } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^mill: evolved .*"budget":950000.*, folded .*"budget":100\b/)
  const completed = milestones().map((m) => (m.project === 'mill' ? { ...m, completed: '2041-03-02' } : m))
  const marked = await against(folded(rows(), completed), replayed())
  assert.equal(marked.length, 1)
  assert.match(marked[0], /^mill milestone 1: evolved .*"completed":null.*, folded .*"completed":"2041-03-02"/)
})
