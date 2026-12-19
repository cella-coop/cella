// Meeting's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and its lifecycle's
// SQL, the CHECK on its status and its trigger's moves, is written as the
// lifecycle's, and meeting.meeting, as installed, judges every pair of
// statuses as it does, and is named apart with its trigger dropped, a
// refusal added or its CHECK dropped; and a fixture log holding each of
// its domain events at every version replays through its upcaster chain
// into its evolve (core models' `replays`). Run by `cella test
// conformance meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, lifecycleDisagreeing, lifecycleUnheld, seedOf, unheld, unlisted, unsaid, vary, type Installed } from '@cella/org-db'
import { evolve, rules, status, upcasters, versions, type Event, type Evolved, type Settling } from '../shared/models/index.ts'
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

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const today = day('2026-10-24')
const days = [day('2026-10-23'), today, day('2026-10-25')]

// States near one each command's guard lets stand: a meeting of today,
// held or cancelled by the write.
const fitting: Settling = { named: 'assembly-2026-10-24', id: 'assembly-2026-10-24', status: 'held', settled: today, day: today, today }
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

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// A meeting in a status, settled on a day where it is settled, so that
// no CHECK but its status's refuses it, and meetings in two statuses
// alike but in what a move sets. Its circle is the assembly, its
// column's DEFAULT.
const installed: Installed = {
  table: 'meeting.meeting',
  key: 'id',
  row: (s) => ({
    id: 'lifecycle-2026-10-24',
    title: 'Lifecycle',
    at: '2026-10-24 10:00',
    place: 'Studio',
    link: null,
    scheduled: '2026-10-01',
    status: s,
    settled: s === 'scheduled' ? null : '2026-10-24',
    minuted: null,
  }),
}

// What the installed meeting.meeting names apart from its lifecycle,
// with `change` made to it first, all of it rolled back after.
const judged = async (change?: string) => {
  await db.query('BEGIN')
  try {
    if (change) {
      await db.query(change)
    }
    return await lifecycleDisagreeing(db, status, installed)
  } finally {
    await db.query('ROLLBACK')
  }
}

test('its CHECK and its trigger\'s moves are written as its lifecycle\'s', () => {
  assert.deepEqual(lifecycleUnheld(sql, status), [])
})

test('meeting.meeting, as installed, judges every pair of statuses, and one undeclared, as its lifecycle does', async () => {
  assert.deepEqual(await judged(), [])
})

test('with its trigger dropped, meeting.meeting lets stand the moves its lifecycle refuses, and is named', async () => {
  const named = await judged('DROP TRIGGER moves ON meeting.meeting')
  for (const [o, n] of [['held', 'cancelled'], ['cancelled', 'held'], ['held', 'held'], ['scheduled', 'scheduled']]) {
    assert.ok(named.includes(`meeting.status: ${o} to ${n} is let stand, which the lifecycle's moves refuse`), named.join('\n'))
  }
})

test('with a refusal its lifecycle has not, meeting.meeting refuses a move its lifecycle lets, and is named', async () => {
  const named = await judged(`
    CREATE FUNCTION meeting.uncancelled() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.status = 'cancelled' THEN RAISE EXCEPTION 'no meeting is cancelled'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER uncancelled BEFORE UPDATE ON meeting.meeting FOR EACH ROW EXECUTE FUNCTION meeting.uncancelled();`)
  assert.deepEqual(named, [`meeting.status: scheduled to cancelled is refused, which the lifecycle's moves let: no meeting is cancelled`])
})

test('with its CHECK on the status dropped, meeting.meeting lets an undeclared status stand, and is named', async () => {
  const named = await judged(`ALTER TABLE meeting.meeting DROP CONSTRAINT meeting_status_check`)
  assert.equal(named[0], 'meeting.status: 0 CHECKs over the status alone, not one')
  assert.ok(named.includes('meeting.status: a row undeclared is let stand, which the lifecycle does not declare'), named.join('\n'))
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
