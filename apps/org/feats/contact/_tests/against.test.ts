// Replay equality's comparison (architecture/getting-there.md, "Replay equality"), on
// no database: `against`, given a fold's rows and commitments as a
// stand-in connection answers them and a replay of its own, names each
// contact the two hold unlike, one on one side alone or a column
// changed, and a commitment on one side alone, and finds none where they
// agree. Run by `cella test slice contact`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import type { Evolved } from '../shared/models/index.ts'

const contact = (id: string, n: number): Evolved => ({
  id, kind: 'company', person: null, name: { commitment: 'ab'.repeat(32), n }, form: 'SCOP SARL', email: null, phone: null,
  address: null, parent: null, tags: ['print'], client: 'active', archived: false,
  commitments: [{ field: 'name', n, commitment: 'ab'.repeat(32) }],
})
const replayed = () => new Map([contact('mill', 1), contact('press', 2)].map((c) => [c.id, c]))

// The fold that replay is equal to: each contact's row, its personal
// columns `redacted` where a commitment stands; and each commitment it
// applied.
const rows = () =>
  [...replayed().values()].map(({ commitments: _, ...c }) => ({ ...c, name: 'redacted' }) as Record<string, unknown> & { id: string })
const commitments = () => [...replayed().values()].map((c) => ({ c: `contact.contact.name ${c.id} ${c.name?.n} ${c.name?.commitment}` }))

// A connection answering `against`'s reads with `held`, then `applied`.
const folded = (held: Record<string, unknown>[], applied = commitments()): Db => ({
  query: async <R>(sql: string) => ({ rows: (sql.includes('cella.commitment') ? applied : held) as R[], rowCount: null }),
})

test('a replay equal to its fold differs in nothing', async () => {
  assert.deepEqual(await against(folded(rows()), replayed()), [])
})

test('a contact the replay misses is named as folded and evolved from no entry', async () => {
  const state = replayed()
  state.delete('press')
  const differ = await against(folded(rows()), state)
  assert.deepEqual(differ, [
    'press: folded, and evolved from no entry',
    `commitment contact.contact.name press 2 ${'ab'.repeat(32)}: folded, and evolved from no entry`,
  ])
})

test('a contact the replay holds and the fold does not is named as evolved, folded nothing', async () => {
  const differ = await against(folded(rows().filter((r) => r.id !== 'press'), commitments().slice(0, 1)), replayed())
  assert.deepEqual(differ.length, 2)
  assert.match(differ[0], /^press: evolved \{.*\}, folded nothing$/)
  assert.match(differ[1], /^commitment contact\.contact\.name press 2 (ab)+: evolved, and not folded$/)
})

test('a column changed on one contact is named with both its rows', async () => {
  const changed = rows().map((r) => (r.id === 'mill' ? { ...r, client: 'lead' } : r))
  const differ = await against(folded(changed), replayed())
  assert.equal(differ.length, 1)
  assert.match(differ[0], /^mill: evolved .*"client":"active".*, folded .*"client":"lead"/)
})
