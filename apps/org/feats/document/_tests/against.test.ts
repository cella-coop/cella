// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// row the two hold unlike, one on one side alone or a column changed,
// and a commitment on one side alone, and finds none where they agree.
// Run by `cella test slice document`.

import { createHash } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import { empty, type Evolved } from '../shared/models/index.ts'

const md5 = (hex: string) => createHash('md5').update(Buffer.from(hex, 'hex')).digest('hex')
const commitment = 'ab'.repeat(32)

const replayed = (): Evolved => {
  const s = empty()
  s.documents.set('rules', { id: 'rules', title: 'Rules', circle: 'ag', embeds: ['motions/m-1'] })
  s.documents.set('rates', { id: 'rates', title: 'Rates', circle: 'coordination', embeds: [] })
  s.updates.set(1, { n: 1, receipt: 1, document: 'rules', author: 'malik@lanterne.example', at: '2041-01-10', bytes: '0102', circle: 'ag' })
  s.versions.set('rules@1', { id: 'rules@1', document: 'rules', n: 1, saved: '2041-01-11', snapshot: '0304', frontier: [{ peer: '1', counter: 2 }], vv: { 1: 3 }, circle: 'ag' })
  s.comments.set(7, {
    id: 7, version: 'rules@1', author: 'malik@lanterne.example', at: '2041-01-12', quote: null, anchor: null, text: { commitment, n: 4 }, resolved: false, circle: 'ag',
  })
  s.adoptions.set(2, { n: 2, receipt: 5, document: 'rules', version: 'rules@1', base: null, adopted: '2041-01-13', circle: 'ag' })
  return s
}

// The fold that replay is equal to: each table's rows as the reads give
// them, bytes as their md5 and JSON parsed, a comment's text `redacted`;
// and each commitment it applied.
const tables = () => {
  const s = replayed()
  return {
    'document.document': [...s.documents.values()],
    'document.update': [...s.updates.values()].map((u) => ({ ...u, bytes: md5(u.bytes) })),
    // a version vector's keys as jsonb orders them, not as evolve does
    'document.version': [...s.versions.values()].map((v) => ({ ...v, snapshot: md5(v.snapshot), vv: { 1: 3 } })),
    'document.comment': [...s.comments.values()].map((c) => ({ ...c, text: 'redacted' })),
    'document.adoption': [...s.adoptions.values()],
    'document.generation': [],
    'document.generated': [],
  } as unknown as Record<string, Record<string, unknown>[]>
}
const commitments = () => [{ c: `malik@lanterne.example 4 ${commitment}` }]

// A connection answering `against`'s read of each table with `held`'s
// rows, and its read of the commitments with `applied`.
const folded = (held = tables(), applied = commitments()): Db => ({
  query: async <R>(sql: string) => ({
    rows: (sql.includes('cella.commitment') ? applied : (held[Object.keys(held).find((t) => sql.includes(`FROM ${t} `)) ?? ''] ?? [])) as R[],
    rowCount: null,
  }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(), replayed()), [])
})

test('a row the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.documents.delete('rates')
  state.comments.delete(7)
  assert.deepEqual(await against(folded(), state), [
    'document rates: folded, and evolved from no entry',
    'comment 7: folded, and evolved from no entry',
    `commitment document.comment.text malik@lanterne.example 4 ${commitment}: folded, and evolved from no entry`,
  ])
})

test('a row the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const held = tables()
  held['document.adoption'] = []
  const differ = await against(folded(held, []), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^adoption 2: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^commitment document\.comment\.text malik@lanterne\.example 4 (ab)+: evolved, and not folded$/)
})

test('a column changed on one row is named with both its rows', async () => {
  const held = tables()
  held['document.update'] = held['document.update'].map((u) => ({ ...u, bytes: md5('ff') }))
  const differ = await against(folded(held), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], new RegExp(`^update 1: evolved .*"bytes":"${md5('0102')}".*, folded .*"bytes":"${md5('ff')}"`))
})
