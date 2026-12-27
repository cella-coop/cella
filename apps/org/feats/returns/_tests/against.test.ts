// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// terms, distribution, share and part the two hold unlike, one on one
// side alone or a column changed, and a commitment on one side alone,
// and finds none where they agree. Run by `cella test slice returns`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const commitment = 'ab'.repeat(32)
const sacha = 'sacha@against.example'

const replayed = (): Evolved => ({
  terms: new Map([['m-2041-001-1', { id: 'm-2041-001-1', policy: 'm-2041-001/1', adopted: '2041-02-03' }]]),
  distributions: new Map([['2040', { id: '2040', year: 2040, currency: 'EUR', surplus: 100_00, approved: '2041-03-01', distributed: null }]]),
  shares: new Map([['2040:work', { distribution: '2040', kind: 'work', hundredths: 10000, amount: 100_00 }]]),
  parts: new Map([
    [`2040:${sacha}:salary`, { distribution: '2040', worker: sacha, basis: 'salary', paid_in: 'EUR', quantity: null, amount: { commitment, n: 2 } }],
  ]),
})

// The fold that replay is equal to: each table's rows, a part's quantity
// and amount null; and each commitment it applied.
const folded = () => ({
  terms: [{ id: 'm-2041-001-1', policy: 'm-2041-001/1', adopted: '2041-02-03' }] as Record<string, unknown>[],
  distributions: [{ id: '2040', year: 2040, currency: 'EUR', surplus: 100_00, approved: '2041-03-01', distributed: null }] as Record<string, unknown>[],
  shares: [{ distribution: '2040', kind: 'work', hundredths: 10000, amount: 100_00 }] as Record<string, unknown>[],
  parts: [{ distribution: '2040', worker: sacha, basis: 'salary', paid_in: 'EUR', quantity: null, amount: null }] as Record<string, unknown>[],
  commitments: [{ c: `returns.part.amount ${sacha} 2 ${commitment}` }],
})

// A connection answering each of `against`'s reads with its table's rows.
const connection = (held: ReturnType<typeof folded>): Db => ({
  query: async <R>(sql: string) => ({
    rows: (sql.includes('cella.commitment')
      ? held.commitments
      : sql.includes('returns.terms')
        ? held.terms
        : sql.includes('returns.share')
          ? held.shares
          : sql.includes('returns.part')
            ? held.parts
            : held.distributions) as R[],
    rowCount: null,
  }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(connection(folded()), replayed()), [])
})

test('a part the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.parts.clear()
  assert.deepEqual(await against(connection(folded()), state), [
    `part 2040:${sacha}:salary: folded, and evolved from no entry`,
    `commitment returns.part.amount ${sacha} 2 ${commitment}: folded, and evolved from no entry`,
  ])
})

test('terms and a share the replay holds and the fold does not are named as evolved, folded nothing', async () => {
  const differ = await against(connection({ ...folded(), terms: [], shares: [] }), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^terms m-2041-001-1: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^share 2040:work: evolved \{.*\}, folded nothing$/)
})

test('a column changed on a distribution is named with both its rows, and a commitment evolve holds alone is named', async () => {
  const held = folded()
  held.distributions = held.distributions.map((r) => ({ ...r, distributed: '2041-03-02' }))
  held.commitments = []
  const differ = await against(connection(held), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^distribution 2040: evolved .*"distributed":null.*, folded .*"distributed":"2041-03-02"/)
  assert.match(differ[1], /^commitment returns\.part\.amount sacha@against\.example 2 (ab)+: evolved, and not folded$/)
})
