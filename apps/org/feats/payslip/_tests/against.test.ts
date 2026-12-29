// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's runs, payslips and commitments
// as a stand-in connection answers them and a replay of its own, names
// each run or payslip the two hold unlike, one on one side alone, a
// column changed or a figure's commitment changed, and finds none where
// they agree. Run by `cella test slice payslip`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved, Slip } from '../shared/models/index.ts'

const hex = (c: string) => c.repeat(64)
const sofia = 'sofia@evolved.example'
const lea = 'lea@evolved.example'

const slip = (month: string, member: string, c: string | null, n: number): Slip => ({
  month, member, currency: 'EUR',
  gross: { commitment: c && hex(c), n }, employee: { commitment: null, n }, employer: { commitment: null, n }, net: { commitment: null, n },
})

const replayed = (): Map<string, Evolved> =>
  new Map(
    [
      { month: '2041-01', generated: '2041-01-25', approved: '2041-01-26', approver: lea, paid: '2041-01-28', payslips: [slip('2041-01', sofia, 'a', 1)] },
      { month: '2041-02', generated: '2041-02-25', approved: null, approver: null, paid: null, payslips: [slip('2041-02', sofia, 'b', 2), slip('2041-02', lea, null, 2)] },
    ].map((r) => [r.month, r as Evolved]),
  )

// The fold that replay is equal to: each run's row, each payslip's, its
// figures null, and the figures' commitments it applied.
const runs = () => [...replayed().values()].map(({ payslips: _, ...r }) => r as Record<string, unknown>)
const slips = () =>
  [...replayed().values()].flatMap((r) => r.payslips.map((p) => ({ month: p.month, member: p.member, currency: p.currency, gross: null, employee: null, employer: null, net: null }) as Record<string, unknown>))
const commitments = () => [{ c: `payslip.payslip.gross ${sofia} 1 ${hex('a')}` }, { c: `payslip.payslip.gross ${sofia} 2 ${hex('b')}` }]

// A connection answering `against`'s three reads with `held` runs,
// `paid` payslips and `applied` commitments.
const folded = (held: Record<string, unknown>[], paid: Record<string, unknown>[], applied: { c: string }[]): Db => ({
  query: async <R>(text: string) => ({
    rows: (text.includes('cella.commitment') ? applied : text.includes('payslip.payslip') ? paid : held) as R[],
    rowCount: null,
  }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(runs(), slips(), commitments()), replayed()), [])
})

test('a run and a payslip the replay misses are named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('2041-01')
  assert.deepEqual(await against(folded(runs(), slips(), commitments()), state), [
    '2041-01: folded, and evolved from no entry',
    `2041-01~${sofia}: folded, and evolved from no entry`,
    `commitment payslip.payslip.gross ${sofia} 1 ${hex('a')}: folded, and evolved from no entry`,
  ])
})

test('a payslip the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(runs(), slips().filter((p) => p.member !== lea), commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], new RegExp(`^2041-02~${lea}: evolved \\{.*\\}, folded nothing$`))
})

test('a column changed on a run and on a payslip is named with both its rows', async () => {
  const run = runs().map((r) => (r.month === '2041-02' ? { ...r, approved: '2041-02-26' } : r))
  const paid = slips().map((p) => (p.member === lea ? { ...p, currency: 'ISK' } : p))
  const differ = await against(folded(run, paid, commitments()), replayed())
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^2041-02: evolved .*"approved":null.*, folded .*"approved":"2041-02-26"/)
  assert.match(differ[1], new RegExp(`^2041-02~${lea}: evolved .*"currency":"EUR".*, folded .*"currency":"ISK"`))
})

test('a figure\'s commitment changed is named on both sides, by its member and entry', async () => {
  const state = replayed()
  const r = state.get('2041-02')
  assert.ok(r)
  state.set('2041-02', { ...r, payslips: [slip('2041-02', sofia, 'c', 2), r.payslips[1]] })
  assert.deepEqual(await against(folded(runs(), slips(), commitments()), state), [
    `commitment payslip.payslip.gross ${sofia} 2 ${hex('b')}: folded, and evolved from no entry`,
    `commitment payslip.payslip.gross ${sofia} 2 ${hex('c')}: evolved, and not folded`,
  ])
})
