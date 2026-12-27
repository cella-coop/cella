// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// row the two hold unlike, one on one side alone or a column changed,
// and a commitment on one side alone, and finds none where they agree.
// Run by `cella test slice motion`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import { empty, type Evolved, type Said } from '../shared/models/index.ts'

const camille = 'camille@lanterne.example'
const said = (n: number): Said => ({ value: 'redacted', commitment: 'ab'.repeat(32), n, subject: camille })
const motion = (id: string, n: number) => ({
  id, circle: 'ag', author: 'ag', proposer: camille, title: said(n), method: 'consent', procedure: 'consent', ballot: 'open',
  proposed: '2026-11-07', deadline: '2026-11-21', body: said(n), closed: null, cutoff: null,
})
const replayed = (): Evolved => {
  const s = empty()
  s.motions.set('m-1', motion('m-1', 1))
  s.motions.set('m-2', motion('m-2', 2))
  s.actions.set('m-1/1', { motion: 'm-1', n: 1, kind: 'policy', args: { kind: 'procedure', wording: 'x' }, option: null, circle: 'ag' })
  s.votes.set(40, { receipt: 40, motion: 'm-1', member: camille, stance: { value: 'consent', commitment: null, n: 3, subject: camille }, at: '2026-11-08', circle: 'ag' })
  return s
}

// The fold that replay is equal to: each table's rows, its personal
// columns as the fold writes them; and each commitment it applied.
const rows = () => ({
  motion: [...replayed().motions.values()].map((m) => ({ ...m, title: 'redacted', body: 'redacted' }) as Record<string, unknown>),
  action: [{ motion: 'm-1', n: 1, kind: 'policy', args: { wording: 'x', kind: 'procedure' }, option: null, circle: 'ag' }] as Record<string, unknown>[],
  option: [] as Record<string, unknown>[],
  vote: [{ receipt: 40, motion: 'm-1', member: camille, stance: 'consent', at: '2026-11-08', circle: 'ag' }] as Record<string, unknown>[],
  ballot: [] as Record<string, unknown>[],
  message: [] as Record<string, unknown>[],
})
const commitments = () =>
  ['m-1', 'm-2'].flatMap((_, i) => ['title', 'body'].map((f) => ({ c: `motion.motion.${f} ${camille} ${i + 1} ${'ab'.repeat(32)}` })))

// A connection answering `against`'s reads with `held`, by the table each
// reads, and its read of the commitments with `applied`.
const folded = (held = rows(), applied = commitments()): Db => ({
  query: async <R>(sql: string) => {
    const table = sql.includes('cella.commitment') ? null : (['motion', 'option', 'action', 'vote', 'ballot', 'message'] as const).find((t) => sql.includes(`FROM motion.${t} `))
    return { rows: (table ? held[table] : applied) as R[], rowCount: null }
  },
})

test('a replay equal to its fold differs in nothing, an action\'s arguments compared whatever their keys\' order', async () => {
  assert.deepEqual(await against(folded(), replayed()), [])
})

test('a motion the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.motions.delete('m-2')
  const differ = await against(folded(), state)
  assert.deepEqual(differ, [
    'motion m-2: folded, and evolved from no entry',
    `commitment motion.motion.title ${camille} 2 ${'ab'.repeat(32)}: folded, and evolved from no entry`,
    `commitment motion.motion.body ${camille} 2 ${'ab'.repeat(32)}: folded, and evolved from no entry`,
  ])
})

test('a stance the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded({ ...rows(), vote: [] }), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^stance 40: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one motion is named with both its rows', async () => {
  const held = rows()
  held.motion = held.motion.map((r) => (r.id === 'm-1' ? { ...r, method: 'majority' } : r))
  const differ = await against(folded(held), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^motion m-1: evolved .*"method":"consent".*, folded .*"method":"majority"/)
})
