// Blob's conformance: its one guard is one its driver lists, from rules;
// its WHENs are its rules, compiled, token for token and in order, and
// each THEN its rule's words; over generated states, the compiled SQL,
// run by Postgres, refuses and allows as `decide` does in TypeScript, by
// the same rule and in the same words (core db's suite); and a fixture
// log holding each of its domain events at every version replays through
// its upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance blob`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, rules, upcasters, versions, type Attaching, type BlobRow, type Event, type Evolved } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('every guard blob registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'blob'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// States near one an attach lets stand: a record of a kind that takes
// attachments, and the attachment the write left on it, the names its
// words say among them.
const near = {
  'blob:attachment:attach': {
    fitting: { kind: 'workers', blob: 'bl-0001', flaw: null, socket: 'workers', attached: 'at-0001' } satisfies Attaching,
    others: { socket: [null], attached: [null] },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today: the coop's own
// statutes a host's write stored, Sacha's profile attached to their
// member record, and Sacha's profile erased.
const statutes: BlobRow = { id: 'bl-0001', class: 'none', subject: null, name: 'statutes.txt', type: 'text/plain', size: 3, bytes: '616263', uploader: 'camille@lanterne.example', uploaded: '2041-02-03' }
const profile: BlobRow = {
  id: 'bl-0002', class: 'profile', subject: 'sacha@lanterne.example', name: { commitment: 'a'.repeat(64), n: 2 }, type: 'application/pdf', size: 3,
  bytes: { commitment: 'b'.repeat(64), n: 2 }, uploader: 'camille@lanterne.example', uploaded: '2041-02-03',
}
const log: Written<Event>[] = [
  { v: 1, event: { type: 'hosted', n: 1, blob: statutes } },
  { v: 1, event: { type: 'attached', n: 2, blob: profile, attachment: { id: 'at-0001', circle: 'ci-0001', record: 'members/sacha@lanterne.example', blob: 'bl-0002' } } },
  { v: 1, event: { type: 'erased', n: 3, subject: 'sacha@lanterne.example', classes: ['profile'] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce<Evolved>((s, e) => evolve(s, e), { blobs: new Map(), attachments: new Map() })
  const state = replays({ versions, upcasters, fold }, log)
  assert.deepEqual(state.blobs.get('bl-0001'), statutes)
  assert.deepEqual(state.attachments.get('at-0001')?.blob, 'bl-0002')
  assert.deepEqual([state.blobs.get('bl-0002')?.name, state.blobs.get('bl-0002')?.bytes], [{ commitment: null, n: 2 }, { commitment: null, n: 2 }])
})
