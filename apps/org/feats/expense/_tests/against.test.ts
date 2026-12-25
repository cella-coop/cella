// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// expense the two hold unlike, one on one side alone or a column
// changed, and each commitment on one side alone, and finds none where
// they agree. Run by `cella test slice expense`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const circle = 'ci-9900'
const sofia = 'sofia@against.example'
const hugo = 'hugo@against.example'
const hex = (c: string) => c.repeat(64)

const expense = (id: string, member: string, n: number, receipt: boolean): Evolved => ({
  circle, id, member, day: '2041-02-01', label: { commitment: hex('a'), n }, category: '625', currency: 'EUR',
  net: 40_00, vat: 8_00, levies: null, receipt: receipt ? { commitment: hex('b'), n } : null, status: 'submitted',
  submitted: '2041-02-02', decided: null, decider: null, reimbursed: null,
})
const replayed = () => new Map([expense('ex-9900', sofia, 1, true), expense('ex-9901', hugo, 2, false)].map((e) => [e.id, e]))

// The fold that replay is equal to: each expense's row, its personal
// values `redacted` and its amounts in minor units as `cella.minor` hands
// them, as text; and the label and receipt commitments it applied.
const rows = () =>
  [...replayed().values()].map(
    (e) => ({ ...e, label: 'redacted', receipt: e.receipt ? 'redacted' : null, net: String(e.net), vat: String(e.vat) }) as Record<string, unknown> & { id: string },
  )
const commitments = () => [
  { c: `expense.expense.label ${sofia} 1 ${hex('a')}` },
  { c: `expense.expense.receipt ${sofia} 1 ${hex('b')}` },
  { c: `expense.expense.label ${hugo} 2 ${hex('a')}` },
]

// A connection answering `against`'s two reads with `held`'s rows and
// `applied`'s commitments.
const folded = (held: Record<string, unknown>[], applied: { c: string }[]): Db => ({
  query: async <R>(text: string) => ({ rows: (text.includes('cella.commitment') ? applied : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows(), commitments()), replayed()), [])
})

test('an expense the replay misses is named as folded and evolved from no entry, and so is its commitment', async () => {
  const state = replayed()
  state.delete('ex-9901')
  assert.deepEqual(await against(folded(rows(), commitments()), state), [
    'ex-9901: folded, and evolved from no entry',
    `commitment expense.expense.label ${hugo} 2 ${hex('a')}: folded, and evolved from no entry`,
  ])
})

test('an expense the replay holds and the fold does not is named as evolved, folded nothing, and so is its commitment', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'ex-9901'), commitments().slice(0, 2)), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^ex-9901: evolved \{.*\}, folded nothing$/)
  assert.equal(differ[1], `commitment expense.expense.label ${hugo} 2 ${hex('a')}: evolved, and not folded`)
})

test('a column changed on one expense is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'ex-9900' ? { ...r, category: '626' } : r))
  const differ = await against(folded(changed, commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^ex-9900: evolved .*"category":"625".*, folded .*"category":"626"/)
})

test('a receipt the fold holds and the replay does not is named on its row and its commitment', async () => {
  const state = replayed()
  const e = state.get('ex-9900')
  assert.ok(e)
  state.set('ex-9900', { ...e, receipt: null })
  const differ = await against(folded(rows(), commitments()), state)
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^ex-9900: evolved .*"receipt":null.*, folded .*"receipt":"redacted"/)
  assert.equal(differ[1], `commitment expense.expense.receipt ${sofia} 1 ${hex('b')}: folded, and evolved from no entry`)
})

test('a label an edit replaced is held by both, the fold keeping its commitment as the replay does, and named where the replay drops it', async () => {
  const state = replayed()
  const e = state.get('ex-9900')
  assert.ok(e)
  state.set('ex-9900', { ...e, replaced: [{ field: 'label', n: 0, commitment: hex('c') }] })
  const applied = [...commitments(), { c: `expense.expense.label ${sofia} 0 ${hex('c')}` }]
  assert.deepEqual(await against(folded(rows(), applied), state), [], 'the replaced commitment is on both sides')
  assert.deepEqual(await against(folded(rows(), applied), replayed()), [`commitment expense.expense.label ${sofia} 0 ${hex('c')}: folded, and evolved from no entry`])
})
