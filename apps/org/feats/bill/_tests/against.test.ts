// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows as a stand-in connection
// answers them and a replay of its own, names each bill the two hold
// unlike, one on one side alone or a column changed, and finds none
// where they agree. Run by `cella test slice bill`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const circle = 'ci-9900'
const sofia = 'sofia@against.example'

const bill = (id: string, reference: string): Evolved => ({
  circle, id, supplier: 'Imprimerie du Parc', reference, issued: '2041-01-28', due: '2041-02-27', label: 'Paper stock', category: '606',
  currency: 'EUR', net: 150_00, vat: 30_00, total: 180_00, status: 'recorded', recorded: '2041-02-01', recorder: sofia,
  approved: null, approver: null, paid: null,
})
const replayed = () => new Map([bill('bi-9900', 'F-1'), bill('bi-9901', 'F-2')].map((b) => [b.id, b]))

// The fold that replay is equal to: each bill's row, its amounts in
// minor units as `cella.minor` hands them, as text.
const rows = () =>
  [...replayed().values()].map((b) => ({ ...b, net: String(b.net), vat: String(b.vat), total: String(b.total) }) as Record<string, unknown> & { id: string })

// A connection answering `against`'s read with `held`.
const folded = (held: Record<string, unknown>[]): Db => ({
  query: async <R>() => ({ rows: held as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('a bill the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('bi-9901')
  assert.deepEqual(await against(folded(rows()), state), ['bi-9901: folded, and evolved from no entry'])
})

test('a bill the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'bi-9901')), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^bi-9901: evolved \{.*\}, folded nothing$/)
})

test('a column changed on one bill is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'bi-9900' ? { ...r, vat: '2999' } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^bi-9900: evolved .*"vat":3000.*, folded .*"vat":2999/)
})
