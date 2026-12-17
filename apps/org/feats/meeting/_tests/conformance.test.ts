// Meeting's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Evolved, type Settling } from '../shared/models/index.ts'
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

test('every guard meeting registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'meeting'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})


const today = day('2026-10-24')
const days = [day('2026-10-23'), today, day('2026-10-25')]

// States near one each command's guard lets stand: a meeting of today,
// held or cancelled by the write.
const fitting: Settling = { id: 'assembly-2026-10-24', status: 'held', settled: today, day: today, today }
const absent = { id: null, status: null, settled: null, day: null }
const near: Record<string, Parameters<typeof vary<Settling>>[0]> = {
  'meeting:meeting:hold': {
    fitting,
    others: { status: ['scheduled', 'cancelled'], settled: [null, days[0]], day: days },
    absent,
  },
  'meeting:meeting:cancel': {
    fitting: { ...fitting, status: 'cancelled', day: days[2] },
    others: { status: ['scheduled', 'held'], settled: [null, days[0]] },
    absent,
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on two
// meetings: one scheduled, its agenda added to, moved and removed, held,
// minuted and an item's presenter erased; one scheduled and cancelled.
const presenter = { $commit: 'a1'.repeat(32) }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'scheduled', n: 1, meeting: 'm-1', circle: 'ag', title: 'Assembly', at: '2041-03-04T10:00', place: 'Studio', link: null, day: '2041-03-01' } },
  { v: 1, event: { type: 'scheduled', n: 2, meeting: 'm-2', circle: 'ag', title: 'Assembly', at: '2041-03-11T10:00', place: '', link: 'https://meet.example/a', day: '2041-03-01' } },
  { v: 1, event: { type: 'added', n: 3, meeting: 'm-1', item: 1, pos: 1, title: 'Accounts', presenter, minutes: 20 } },
  { v: 1, event: { type: 'added', n: 4, meeting: 'm-1', item: 2, pos: 2, title: 'Rules', presenter, minutes: null } },
  { v: 1, event: { type: 'moved', n: 5, meeting: 'm-1', item: 2, pos: 0.5 } },
  { v: 1, event: { type: 'removed', n: 6, meeting: 'm-1', item: 1 } },
  { v: 1, event: { type: 'held', n: 7, meeting: 'm-1', day: '2041-03-04' } },
  { v: 1, event: { type: 'minuted', n: 8, meeting: 'm-1', day: '2041-03-05' } },
  { v: 1, event: { type: 'erased', n: 9, meeting: 'm-1', item: 2 } },
  { v: 1, event: { type: 'cancelled', n: 10, meeting: 'm-2', day: '2041-03-08' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.meeting, evolve(m.get(e.meeting) ?? null, e)), new Map<string, Evolved>())
  const meetings = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([meetings.get('m-1')?.status, meetings.get('m-1')?.minuted, meetings.get('m-2')?.status], ['held', '2041-03-05', 'cancelled'])
  assert.equal(meetings.get('m-1')?.agenda[0]?.presenter.commitment, null)
})
