// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// task the two hold unlike, one on one side alone, a column changed or
// its title's commitment changed, and finds none where they agree. Run
// by `cella test slice task`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const hex = (c: string) => c.repeat(64)

const replayed = (): Map<string, Evolved> =>
  new Map(
    [
      { id: 't-9900', title: { commitment: hex('a'), n: 1 }, status: 'active', priority: 'high', due: '2041-03-01', created: '2041-02-01', completed: null },
      { id: 't-9901', title: { commitment: null, n: 3 }, status: 'done', priority: 'normal', due: null, created: '2041-02-03', completed: '2041-02-04' },
    ].map((t) => [t.id, t as Evolved]),
  )

// The fold that replay is equal to: each task's row, its title
// `redacted`, and the title commitments it applied.
const rows = () => [...replayed().values()].map((t) => ({ ...t, title: 'redacted' }) as Record<string, unknown> & { id: string })
const commitments = () => [{ c: `t-9900 1 ${hex('a')}` }]

// A connection answering `against`'s two reads with `held`'s rows and
// `applied`'s commitments.
const folded = (held: Record<string, unknown>[], applied: { c: string }[]): Db => ({
  query: async <R>(text: string) => ({ rows: (text.includes('cella.commitment') ? applied : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows(), commitments()), replayed()), [])
})

test('a task the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('t-9901')
  assert.deepEqual(await against(folded(rows(), commitments()), state), ['t-9901: folded, and evolved from no entry'])
})

test('a task the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 't-9901'), commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^t-9901: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one task is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 't-9900' ? { ...r, status: 'review' } : r))
  const differ = await against(folded(changed, commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^t-9900: evolved .*"status":"active".*, folded .*"status":"review"/)
})

test('a title\'s commitment changed is named on both sides, by its task', async () => {
  const state = replayed()
  const t = state.get('t-9900')
  assert.ok(t)
  state.set('t-9900', { ...t, title: { commitment: hex('b'), n: 1 } })
  assert.deepEqual(await against(folded(rows(), commitments()), state), [
    `commitment task.task.title t-9900 1 ${hex('a')}: folded, and evolved from no entry`,
    `commitment task.task.title t-9900 1 ${hex('b')}: evolved, and not folded`,
  ])
})
