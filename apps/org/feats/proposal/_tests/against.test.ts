// Replay equality's comparison (architecture.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// proposal the two hold unlike, one on one side alone, a column changed
// or its title's commitment changed, and finds none where they agree.
// Run by `cella test slice proposal`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const circle = 'ci-9900'
const hex = (c: string) => c.repeat(64)

const replayed = (): Map<string, Evolved> =>
  new Map(
    [
      { circle, id: 'pr-9900', title: { commitment: hex('a'), n: 1 }, joint: null, state: 'open', created: '2041-02-01', opened: '2041-02-02', ended: null, motion: null, adopted: null },
      { circle, id: 'pr-9901', title: { commitment: null, n: 3 }, joint: 'ci-9901', state: 'draft', created: '2041-02-03', opened: null, ended: null, motion: null, adopted: null },
    ].map((p) => [p.id, p as Evolved]),
  )

// The fold that replay is equal to: each proposal's row, its title
// `redacted`, and the title commitments it applied.
const rows = () => [...replayed().values()].map((p) => ({ ...p, title: 'redacted' }) as Record<string, unknown> & { id: string })
const commitments = () => [{ c: `pr-9900 1 ${hex('a')}` }]

// A connection answering `against`'s two reads with `held`'s rows and
// `applied`'s commitments.
const folded = (held: Record<string, unknown>[], applied: { c: string }[]): Db => ({
  query: async <R>(text: string) => ({ rows: (text.includes('cella.commitment') ? applied : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows(), commitments()), replayed()), [])
})

test('a proposal the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('pr-9901')
  assert.deepEqual(await against(folded(rows(), commitments()), state), ['pr-9901: folded, and evolved from no entry'])
})

test('a proposal the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'pr-9901'), commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^pr-9901: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one proposal is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'pr-9900' ? { ...r, state: 'withdrawn' } : r))
  const differ = await against(folded(changed, commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^pr-9900: evolved .*"state":"open".*, folded .*"state":"withdrawn"/)
})

test('a title\'s commitment changed is named on both sides, by its proposal', async () => {
  const state = replayed()
  const p = state.get('pr-9900')
  assert.ok(p)
  state.set('pr-9900', { ...p, title: { commitment: hex('b'), n: 1 } })
  assert.deepEqual(await against(folded(rows(), commitments()), state), [
    `commitment proposal.proposal.title pr-9900 1 ${hex('a')}: folded, and evolved from no entry`,
    `commitment proposal.proposal.title pr-9900 1 ${hex('b')}: evolved, and not folded`,
  ])
})
