// Document's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each
// THEN its rule's words; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule and in the same words
// (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance document`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { empty, evolve, rules, upcasters, versions, type Adopting, type Event, type Evolved, type Generating, type Handmade } from '../shared/models/index.ts'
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

test('every guard document registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'document'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const days = [day('2026-12-20'), day('2027-01-01'), day('2027-02-01')]
const handmade = { fitting: { generated: null } satisfies Handmade, others: { generated: ['statutes'] } }

// States near one each command's guard lets stand: the statutes'
// generated version reading the day its motion's change applies, and a
// document no policy generates.
const near = {
  'document:document:generate': {
    fitting: { document: 'statutes', motion: 'mo-0004', asked: 'statutes-v3', generated: 'statutes', cited: null, version: 'statutes-v3', day: days[1], reads: days[1] } satisfies Generating,
    others: { generated: [null], cited: ['statutes-v2'], version: [null], day: [null, days[0], days[2]], reads: [null, days[0], days[2]] },
    absent: { generated: null, cited: null, version: null, day: null },
  },
  'document:document:edit': handmade,
  'document:document:version': handmade,
  'document:document:adopt': handmade,
} as const

// `adopts` judges adopt and generate by the write's adoption alone: one
// of a version the document holds.
const adopting = {
  fitting: { document: 'statutes', asked: 'statutes-v3', receipt: 7, version: 'statutes-v3' } satisfies Adopting,
  others: { receipt: [null], version: [null] },
  absent: { receipt: null, version: null },
}

const states = (fn: string) => (op: string) =>
  vary((fn === 'document.adopts' ? adopting : near[op as keyof typeof near]) as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states(g.fn)), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on one
// document: started, an update appended, a version saved, a comment
// made, an adoption; then, as if generated from a circle's policies
// already, a second version generated and adopted; then the comment's
// author erased.
const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const commentText = { $commit: 'a1'.repeat(32) }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'started', n: 1, actor: sofia, date: '2026-12-14', p: { document: 'doc-1', title: 'Statutes', circle: 'assembly', update: null } } },
  { v: 1, event: { type: 'edited', n: 2, actor: sofia, date: '2026-12-14', p: { document: 'doc-1', appended: 1, receipt: 1, update: 'deadbeef' } } },
  { v: 1, event: { type: 'saved', n: 3, date: '2026-12-14', p: { document: 'doc-1', n: 1, snapshot: 'cafebabe', frontier: null, vv: null } } },
  { v: 1, event: { type: 'commented', n: 4, actor: hugo, date: '2026-12-14', p: { comment: 1, version: 'doc-1@1', quote: 'some text', anchor: null, text: commentText } } },
  { v: 1, event: { type: 'adopted', n: 5, date: '2026-12-14', p: { document: 'doc-1', version: 'doc-1@1', adoption: 1, receipt: 1, base: null } } },
  {
    v: 1,
    event: {
      type: 'generated',
      n: 6,
      actor: sofia,
      date: '2026-12-15',
      p: { document: 'doc-1', n: 2, version: 'doc-1@2', snapshot: 'f00dcafe', frontier: null, vv: null, motion: 'mo-1', reads: '2026-12-15', adoption: 2, receipt: 2, base: null, update: null },
    },
  },
  { v: 1, event: { type: 'erased', n: 7, author: hugo } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const seeded: Evolved = { ...empty(), generated: new Map([['doc-1', { document: 'doc-1', circle: 'assembly', template: null }]]) }
  const fold = (events: readonly Event[]): Evolved => events.reduce((s, e) => evolve(s, e), seeded)
  const state = replays({ versions, upcasters, fold }, log)
  assert.equal(state.adoptions.get(2)?.version, 'doc-1@2')
  assert.equal(state.comments.get(1)?.text.commitment, null)
})
