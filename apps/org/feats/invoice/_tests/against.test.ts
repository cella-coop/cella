// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// invoice the two hold unlike, one on one side alone or a column
// changed, and a commitment on one side alone, and finds none where they
// agree. Run by `cella test slice invoice`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const seller = { name: 'Lanterne', form: 'SCOP SARL', capital: null, siren: '000000000', rcs: 'Bobigny', vat: 'FR00000000000', seat: 'Montreuil' }

const invoice = (id: string, number: number, n: number): Evolved => ({
  id, series: 'T-2041', number, issued: '2041-02-03', due: '2041-03-05', bill_to: { commitment: 'ab'.repeat(32), n },
  bill_address: null, seller, label: 'Posters, spring', currency: 'EUR', net: 2050_00, vat: 410_00, total: 2460_00,
  sent: null, voided: null, reason: null,
})
const replayed = () => new Map([invoice('T-2041-0001', 1, 1), invoice('T-2041-0002', 2, 2)].map((i) => [i.id, i]))

// The fold that replay is equal to: each invoice's row, its personal
// columns `redacted` where a commitment stands, its seller as jsonb hands
// it back, keys reordered, and its amounts in minor units as
// `cella.minor` hands them, as text; and each commitment it applied.
const rows = () =>
  [...replayed().values()].map(
    (i) =>
      ({
        ...i, bill_to: 'redacted', seller: Object.fromEntries(Object.entries(seller).reverse()),
        net: String(i.net), vat: String(i.vat), total: String(i.total),
      }) as Record<string, unknown> & { id: string },
  )
const commitments = () => [...replayed().values()].map((i) => ({ c: `invoice.invoice.bill_to ${i.id} ${i.bill_to.n} ${i.bill_to.commitment}` }))

// A connection answering `against`'s reads with `held`, then `applied`.
const folded = (held: Record<string, unknown>[], applied = commitments()): Db => ({
  query: async <R>(sql: string) => ({ rows: (sql.includes('cella.commitment') ? applied : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('an invoice the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('T-2041-0002')
  const differ = await against(folded(rows()), state)
  assert.deepEqual(differ, [
    'T-2041-0002: folded, and evolved from no entry',
    `commitment invoice.invoice.bill_to T-2041-0002 2 ${'ab'.repeat(32)}: folded, and evolved from no entry`,
  ])
})

test('an invoice the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'T-2041-0002'), commitments().slice(0, 1)), replayed())
  assert.deepEqual(differ.length, 2)
  assert.match(differ[0], /^T-2041-0002: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^commitment invoice\.invoice\.bill_to T-2041-0002 2 (ab)+: evolved, and not folded$/)
})

test('a column changed on one invoice is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'T-2041-0001' ? { ...r, vat: '40999' } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^T-2041-0001: evolved .*"vat":41000.*, folded .*"vat":40999/)
})
