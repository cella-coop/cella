// Replay equality's comparison (architecture.md, "Replay equality"), on
// no database: `against`, given a fold's rows as a stand-in connection
// answers them and a replay of its own, names each membership the two
// hold unlike, one on one side alone or a column changed, and finds none
// where they agree; the shares of a member an extender credited are left
// out, and only theirs. Run by `cella test slice membership`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const sofia = 'sofia@against.example'
const hugo = 'hugo@against.example'

const member = (address: string): Evolved => ({
  address, status: 'active', since: '2041-02-02', shares: 1, invited: '2041-02-01', applied: null,
  suspended: null, reinstated: null, exited: null, exit: null,
})
const replayed = () => new Map([member(sofia), member(hugo)].map((m) => [m.address, m]))

// The fold that replay is equal to: each membership's row.
const rows = () => [...replayed().values()].map((m) => ({ ...m }) as Record<string, unknown> & { address: string })

// A connection answering `against`'s read with `held`.
const folded = (held: Record<string, unknown>[]): Db => ({
  query: async <R>() => ({ rows: held as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('a membership the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete(hugo)
  assert.deepEqual(await against(folded(rows()), state), [`${hugo}: folded, and evolved from no entry`])
})

test('a membership the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.address !== hugo)), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], new RegExp(`^${hugo}: evolved \\{.*\\}, folded nothing$`))
})

test('a column changed on one membership is named with both its rows', async () => {
  const changed = rows().map((r) => (r.address === sofia ? { ...r, status: 'suspended', suspended: '2041-02-05' } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], new RegExp(`^${sofia}: evolved .*"status":"active".*, folded .*"status":"suspended"`))
})

test('shares an extender credited are left out for that member alone', async () => {
  const changed = rows().map((r) => ({ ...r, shares: 3 }))
  const differ = await against(folded(changed), replayed(), new Set([sofia]))
  assert.equal(differ.length, 1)
  assert.match(differ[0], new RegExp(`^${hugo}: evolved .*"shares":1.*, folded .*"shares":3`))
})
