// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// account, period and terms the two hold unlike, one on one side alone
// or a column changed, and a commitment on one side alone, and finds
// none where they agree. Run by `cella test slice account`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Charted, Evolved } from '../shared/models/index.ts'

const commitment = 'ab'.repeat(32)
const sacha = 'sacha@against.example'

const replayed = (): Evolved => ({
  accounts: new Map<string, Charted>([
    ['1013', { code: '1013', label: 'Capital', committed: null, kind: 'equity', parent: null, holder: null, frozen: false, cash: false }],
    ['101301', { code: '101301', label: null, committed: { commitment, n: 2 }, kind: 'equity', parent: '1013', holder: sacha, frozen: false, cash: false }],
  ]),
  periods: new Map([['2041-01', { month: '2041-01', closed: '2041-02-03' }]]),
  terms: new Map([['m-2041-001-1', { id: 'm-2041-001-1', policy: 'm-2041-001/1', adopted: '2041-02-03' }]]),
})

// The fold that replay is equal to: each table's rows, a capital
// account's label `redacted`; and each commitment it applied.
const folded = () => ({
  accounts: [
    { code: '1013', label: 'Capital', kind: 'equity', parent: null, holder: null, frozen: false, cash: false },
    { code: '101301', label: 'redacted', kind: 'equity', parent: '1013', holder: sacha, frozen: false, cash: false },
  ] as Record<string, unknown>[],
  periods: [{ month: '2041-01', closed: '2041-02-03' }] as Record<string, unknown>[],
  terms: [{ id: 'm-2041-001-1', policy: 'm-2041-001/1', adopted: '2041-02-03' }] as Record<string, unknown>[],
  commitments: [{ c: `account.account.label ${sacha} 2 ${commitment}` }],
})

// A connection answering each of `against`'s reads with its table's rows.
const connection = (held: ReturnType<typeof folded>): Db => ({
  query: async <R>(sql: string) => ({
    rows: (sql.includes('cella.commitment')
      ? held.commitments
      : sql.includes('account.period')
        ? held.periods
        : sql.includes('account.terms')
          ? held.terms
          : held.accounts) as R[],
    rowCount: null,
  }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(connection(folded()), replayed()), [])
})

test('an account the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.accounts.delete('101301')
  assert.deepEqual(await against(connection(folded()), state), [
    'account 101301: folded, and evolved from no entry',
    `commitment account.account.label ${sacha} 2 ${commitment}: folded, and evolved from no entry`,
  ])
})

test('a period and terms the replay holds and the fold does not are named as evolved, folded nothing', async () => {
  const differ = await against(connection({ ...folded(), periods: [], terms: [] }), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^period 2041-01: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^terms m-2041-001-1: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one account is named with both its rows, and a commitment evolve holds alone is named', async () => {
  const held = folded()
  held.accounts = held.accounts.map((r) => (r.code === '101301' ? { ...r, frozen: true } : r))
  held.commitments = []
  const differ = await against(connection(held), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^account 101301: evolved .*"frozen":false.*, folded .*"frozen":true/)
  assert.match(differ[1], /^commitment account\.account\.label sacha@against\.example 2 (ab)+: evolved, and not folded$/)
})
