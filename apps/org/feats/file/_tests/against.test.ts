// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// file the two hold unlike, one on one side alone or a column changed,
// and a commitment on one side alone, and finds none where they agree.
// Run by `cella test slice file`.

import { createHash } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const md5 = (hex: string) => createHash('md5').update(Buffer.from(hex, 'hex')).digest('hex')
const malik = 'malik@lanterne.example'
const name = 'ab'.repeat(32)
const bytes = 'cd'.repeat(32)

const replayed = (): Map<string, Evolved> =>
  new Map<string, Evolved>([
    ['fi-0001', { id: 'fi-0001', blob: 'bl-0001', class: 'none', subject: null, name: 'statutes.pdf', type: 'application/pdf', size: 2, bytes: '0102', uploader: malik, uploaded: '2041-01-10' }],
    ['fi-0002', {
      id: 'fi-0002', blob: 'bl-0002', class: 'expense-receipt', subject: malik, name: { commitment: name, n: 4 }, type: 'image/png', size: 9, bytes: { commitment: bytes, n: 4 },
      uploader: malik, uploaded: '2041-01-11',
    }],
  ])

// The fold that replay is equal to: each file as the read gives it, its
// bytes as their md5, a personal one's name `redacted` and bytes null;
// and each commitment it applied.
const files = () => [...replayed().values()].map((f) => ({
  ...f,
  name: typeof f.name === 'string' ? f.name : 'redacted',
  bytes: typeof f.bytes === 'string' ? md5(f.bytes) : null,
})) as Record<string, unknown>[]
const commitments = () => [{ c: `blob.receipt.name ${malik} 4 ${name}` }, { c: `blob.receipt.bytes ${malik} 4 ${bytes}` }]

// A connection answering `against`'s read of the files with `held`, and
// its read of the commitments with `applied`.
const folded = (held = files(), applied = commitments()): Db => ({
  query: async <R>(sql: string) => ({ rows: (sql.includes('cella.commitment') ? applied : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(), replayed()), [])
})

test('a file the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('fi-0002')
  assert.deepEqual(await against(folded(), state), [
    'file fi-0002: folded, and evolved from no entry',
    `commitment blob.receipt.name ${malik} 4 ${name}: folded, and evolved from no entry`,
    `commitment blob.receipt.bytes ${malik} 4 ${bytes}: folded, and evolved from no entry`,
  ])
})

test('a file the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(files().filter((f) => f.id !== 'fi-0002'), []), replayed())
  assert.equal(differ.length, 3)
  assert.match(differ[0], /^file fi-0002: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^commitment blob\.receipt\.name malik@lanterne\.example 4 (ab)+: evolved, and not folded$/)
  assert.match(differ[2], /^commitment blob\.receipt\.bytes malik@lanterne\.example 4 (cd)+: evolved, and not folded$/)
})

test('a column changed on one file is named with both its rows', async () => {
  const differ = await against(folded(files().map((f) => (f.id === 'fi-0001' ? { ...f, bytes: md5('ff') } : f))), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], new RegExp(`^file fi-0001: evolved .*"bytes":"${md5('0102')}".*, folded .*"bytes":"${md5('ff')}"`))
})
