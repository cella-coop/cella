// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// entry or month the two hold unlike, one on one side alone, a column
// changed or a commitment to an entry's minutes changed, and finds none
// where they agree. Run by `cella test slice timesheet`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import { key, type Evolved, type Month, type Timed } from '../shared/models/index.ts'

const circle = 'ci-9900'
const sacha = 'sacha@against.example'
const hex = (c: string) => c.repeat(64)

const replayed = (): Evolved => {
  const entries: Timed[] = [
    { circle, id: '9900', member: sacha, day: '2041-02-01', minutes: 1, billable: true, note: 'Wireframes', committed: [{ commitment: hex('a'), n: 2 }, { commitment: hex('b'), n: 4 }] },
    { circle, id: '9901', member: sacha, day: '2041-02-02', minutes: null, billable: false, note: '', committed: [{ commitment: hex('c'), n: 1 }] },
  ]
  const months: Month[] = [{ circle, member: sacha, month: '2041-02', submitted: '2041-03-01', approved: null, approver: null }]
  return { entries: new Map(entries.map((t) => [t.id, t])), months: new Map(months.map((m) => [key(m), m])) }
}

// The fold that replay is equal to: each entry's row, each month's, and
// the commitments to the minutes it applied.
const entryRows = () => [...replayed().entries.values()].map(({ committed: _, ...t }) => t as Record<string, unknown>)
const monthRows = () => [...replayed().months.values()].map((m) => ({ ...m }) as Record<string, unknown>)
const commitments = () => [{ c: `${sacha} 2 ${hex('a')}` }, { c: `${sacha} 4 ${hex('b')}` }, { c: `${sacha} 1 ${hex('c')}` }]

// A connection answering `against`'s three reads with `entries`', `months`'
// and `applied`'s rows.
const folded = (entries: Record<string, unknown>[], months: Record<string, unknown>[], applied: { c: string }[]): Db => ({
  query: async <R>(text: string) => ({
    rows: (text.includes('cella.commitment') ? applied : text.includes('timesheet.period') ? months : entries) as R[],
    rowCount: null,
  }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(entryRows(), monthRows(), commitments()), replayed()), [])
})

test('an entry the replay misses is named as folded and evolved from no entry, with its commitment', async () => {
  const state = replayed()
  state.entries.delete('9901')
  assert.deepEqual(await against(folded(entryRows(), monthRows(), commitments()), state), [
    'entry 9901: folded, and evolved from no entry',
    `commitment timesheet.entry.minutes ${sacha} 1 ${hex('c')}: folded, and evolved from no entry`,
  ])
})

test('an entry the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(entryRows().filter((r) => r.id !== '9901'), monthRows(), commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^entry 9901: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one entry is named with both its rows', async () => {
  const changed = entryRows().map((r) => (r.id === '9900' ? { ...r, billable: false } : r))
  const differ = await against(folded(changed, monthRows(), commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^entry 9900: evolved .*"billable":true.*, folded .*"billable":false/)
})

test('a month changed, or on one side alone, is named by its key', async () => {
  const approved = monthRows().map((m) => ({ ...m, approved: '2041-03-02', approver: 'camille@against.example' }))
  const differ = await against(folded(entryRows(), approved, commitments()), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], new RegExp(`^month ${sacha} 2041-02 ${circle}: evolved .*"approved":null.*, folded .*"approved":"2041-03-02"`))
  assert.deepEqual(await against(folded(entryRows(), [], commitments()), replayed()), [
    `month ${sacha} 2041-02 ${circle}: evolved {"approved":null,"approver":null,"circle":"${circle}","member":"${sacha}","month":"2041-02","submitted":"2041-03-01"}, folded nothing`,
  ])
})

test('a commitment to an entry\'s minutes changed is named on both sides, by its member', async () => {
  const state = replayed()
  const t = state.entries.get('9900')
  assert.ok(t)
  state.entries.set('9900', { ...t, committed: [{ commitment: hex('a'), n: 2 }, { commitment: hex('d'), n: 4 }] })
  assert.deepEqual(await against(folded(entryRows(), monthRows(), commitments()), state), [
    `commitment timesheet.entry.minutes ${sacha} 4 ${hex('b')}: folded, and evolved from no entry`,
    `commitment timesheet.entry.minutes ${sacha} 4 ${hex('d')}: evolved, and not folded`,
  ])
})
