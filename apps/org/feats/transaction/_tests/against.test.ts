// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's entries, lines, counter and
// commitments as a stand-in connection answers them and a replay of its
// own, names each entry the two hold unlike, one on one side alone or a
// column changed, a line's among them, the counter at another number or missing,
// and a commitment on one side alone, and finds none where they agree.
// Run by `cella test slice transaction`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved, Journal } from '../shared/models/index.ts'

const sacha = 'sacha@evolved.example'
const commitment = 'ab'.repeat(32)
const posted = (id: string, n: number): Evolved => ({
  id, date: '2041-02-03', label: 'Draw', corrects: null, currency: 'EUR',
  lines: [
    { n: 1, account: '455', side: 'debit', amount: { commitment, n }, person: sacha },
    { n: 2, account: '512', side: 'credit', amount: { commitment, n }, person: sacha },
    { n: 3, account: '606', side: 'debit', amount: 5_00, person: null },
    { n: 4, account: '401', side: 'credit', amount: 5_00, person: null },
  ],
})
const replayed = (): Journal => ({
  entries: new Map([posted('je-0001', 1), posted('je-0002', 2)].map((e) => [e.id, e])),
  last: 2,
  commitments: [{ subject: sacha, n: 1, commitment }, { subject: sacha, n: 2, commitment }],
})

// The fold that replay is equal to: each entry's row, its lines, a
// person's with no amount, the counter, and each commitment it applied.
const rows = () => [...replayed().entries.values()].map(({ lines: _, ...e }) => e as Record<string, unknown>)
const lines = () =>
  [...replayed().entries.values()].flatMap((e) => e.lines.map((l) => ({ entry: e.id, ...l, amount: typeof l.amount === 'number' ? String(l.amount) : null })))
const commitments = () => replayed().commitments.map((k) => ({ c: `transaction.line.amount ${k.subject} ${k.n} ${k.commitment}` }))

// A connection answering `against`'s reads with what the fold holds.
const folded = (held = rows(), booked: Record<string, unknown>[] = lines(), last: number | null = 2, applied = commitments()): Db => ({
  query: async <R>(sql: string) => ({
    rows: (sql.includes('cella.commitment') ? applied : sql.includes('transaction.journal') ? (last === null ? [] : [{ last }]) : sql.includes('transaction.line') ? booked : held) as R[],
    rowCount: null,
  }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(), replayed()), [])
})

test('a fold missing its journal counter is named, though the replay counts none', async () => {
  const empty: Journal = { entries: new Map(), last: 0, commitments: [] }
  assert.deepEqual(await against(folded([], [], null, []), empty), ['journal: folded 0 counter rows, not one'])
})

test('an entry the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.entries.delete('je-0002')
  state.commitments.pop()
  state.last = 1
  const differ = await against(folded(), state)
  assert.deepEqual(differ, [
    'je-0002: folded, and evolved from no entry',
    'journal: evolved its last entry 1, folded 2',
    `commitment transaction.line.amount ${sacha} 2 ${commitment}: folded, and evolved from no entry`,
  ])
})

test('an entry the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(
    folded(rows().filter((r) => r.id !== 'je-0002'), lines().filter((l) => l.entry !== 'je-0002'), 1, commitments().slice(0, 1)),
    replayed(),
  )
  assert.equal(differ.length, 3)
  assert.match(differ[0], /^je-0002: evolved \{.*\}, folded nothing$/)
  assert.equal(differ[1], 'journal: evolved its last entry 2, folded 1')
  assert.match(differ[2], /^commitment transaction\.line\.amount sacha@evolved\.example 2 (ab)+: evolved, and not folded$/)
})

test('a column changed on one entry, or on one of its lines, is named with both its rows', async () => {
  const relabelled = rows().map((r) => (r.id === 'je-0001' ? { ...r, label: 'Drawn' } : r))
  const differ = await against(folded(relabelled), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^je-0001: evolved .*"label":"Draw".*, folded .*"label":"Drawn"/)
  const moved = lines().map((l) => (l.entry === 'je-0002' && l.n === 3 ? { ...l, amount: '600' } : l))
  const lined = await against(folded(rows(), moved), replayed())
  assert.equal(lined.length, 1)
  assert.match(lined[0], /^je-0002: evolved .*"amount":500.*, folded .*"amount":600/)
})
