// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// worker the two hold unlike, one on one side alone or a column changed,
// and a commitment on one side alone, and finds none where they agree.
// Run by `cella test slice employment`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const worker = (address: string, n: number): Evolved => ({
  address, name: { commitment: 'ab'.repeat(32), n }, job: 'developer', contract: 'permanent', start: '2041-03-01', until: null,
  minutes: 2100, hired: '2041-02-03', membership: null,
})
const replayed = () => new Map([worker('sacha', 1), worker('noor', 2)].map((w) => [w.address, w]))

// The fold that replay is equal to: each worker's row, their name
// `redacted` where a commitment stands; and each commitment it applied.
const rows = () => [...replayed().values()].map((w) => ({ ...w, name: 'redacted' }) as Record<string, unknown> & { address: string })
const commitments = () => [...replayed().values()].map((w) => ({ c: `employment.worker.name ${w.address} ${w.name?.n} ${w.name?.commitment}` }))

// A connection answering `against`'s reads with `held`, then `applied`.
const folded = (held: Record<string, unknown>[], applied = commitments()): Db => ({
  query: async <R>(sql: string) => ({ rows: (sql.includes('cella.commitment') ? applied : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('a worker the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('noor')
  const differ = await against(folded(rows()), state)
  assert.deepEqual(differ, [
    'noor: folded, and evolved from no entry',
    `commitment employment.worker.name noor 2 ${'ab'.repeat(32)}: folded, and evolved from no entry`,
  ])
})

test('a worker the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.address !== 'noor'), commitments().slice(0, 1)), replayed())
  assert.deepEqual(differ.length, 2)
  assert.match(differ[0], /^noor: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^commitment employment\.worker\.name noor 2 (ab)+: evolved, and not folded$/)
})

test('a column changed on one worker is named with both its rows', async () => {
  const changed = rows().map((r) => (r.address === 'sacha' ? { ...r, minutes: 1680 } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^sacha: evolved .*"minutes":2100.*, folded .*"minutes":1680/)
})
