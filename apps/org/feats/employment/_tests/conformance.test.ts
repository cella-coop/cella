// Employment's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each
// THEN its rule's words; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule and in the same words
// (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance employment`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Carrying, type Ending, type Event, type Evolved, type Hiring } from '../shared/models/index.ts'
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

test('every guard employment registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'employment'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})


const [today, first, last] = [day('2026-11-02'), day('2026-11-16'), day('2027-05-15')]

// States near one each command's guard lets stand: a fixed-term worker
// hired today, on the contract the write names.
const fitting: Hiring = {
  address: 'ines@lanterne.example',
  hired: today,
  contract: 'fixed-term',
  start: first,
  until: last,
  minutes: 1800,
  namedContract: 'fixed-term',
  namedStart: first,
  namedUntil: last,
  namedMinutes: 1800,
  working: 'web',
  today,
}
const near: Record<string, Parameters<typeof vary<Hiring>>[0]> = {
  'employment:worker:hire': {
    fitting,
    others: {
      hired: [day('2026-11-01')],
      namedContract: [null, 'permanent'],
      namedStart: [null, today],
      namedUntil: [null, first],
      until: [null],
      namedMinutes: [null, 2400],
    },
    absent: { address: null, hired: null, contract: null, start: null, until: null, minutes: null },
  },
}

// `ends` judges a leaving by the worker as it leaves them and the last day
// it names: one hired before the day, ending on it.
const ending: Parameters<typeof vary<Ending>>[0] = {
  fitting: { address: 'ines@lanterne.example', hired: today, until: last, namedUntil: last, today },
  others: { hired: [day('2027-06-01')], until: [null, first, day('2026-11-01')], namedUntil: [null, first], today: [first, day('2027-06-01')] },
  absent: { address: null, hired: null, until: null },
}

// `carries` judges a hire by the key the payload names alone.
const carrying: Parameters<typeof vary<Carrying>>[0] = {
  fitting: { key: 'a1b2c3', device: 'a1b2c3' },
  others: { key: [null] },
}

const states = (fn: string) => (op: string) =>
  (fn === 'employment.carries'
    ? vary(carrying, 400, seedOf(op))
    : fn === 'employment.ends'
      ? vary(ending, 400, seedOf(op))
      : vary(near[op], 400, seedOf(op))) as readonly object[]

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing<object>(db, rules, g, states(g.fn)), [], g.fn)
  }
})

// Each domain event at every version, on two workers: one hired permanent
// at v1, with no circle membership, and erased; one hired fixed-term at
// v2, with the circle membership the hire made, who left early.
const workerName = { $commit: 'a1'.repeat(32) }
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'hired',
      n: 1,
      worker: 'sofia@lanterne.example',
      name: workerName,
      job: 'Baker',
      contract: 'permanent',
      start: '2026-01-01',
      until: null,
      minutes: 2400,
      date: '2026-01-01',
    },
  },
  { v: 1, event: { type: 'erased', n: 2, worker: 'sofia@lanterne.example' } },
  {
    v: 2,
    event: {
      type: 'hired',
      n: 3,
      worker: 'ines@lanterne.example',
      name: workerName,
      job: 'Cook',
      contract: 'fixed-term',
      start: '2026-02-01',
      until: '2026-08-01',
      minutes: 1800,
      date: '2026-02-01',
      membership: 7,
    },
  },
  { v: 1, event: { type: 'left', n: 4, worker: 'ines@lanterne.example', until: '2026-06-30' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.worker, evolve(m.get(e.worker) ?? null, e)), new Map<string, Evolved>())
  const workers = replays({ versions, upcasters, fold }, log)
  assert.equal(workers.get('sofia@lanterne.example')?.name?.commitment, null)
  assert.equal(workers.get('ines@lanterne.example')?.contract, 'fixed-term')
  assert.equal(workers.get('ines@lanterne.example')?.until, '2026-06-30')
  assert.equal(workers.get('ines@lanterne.example')?.membership, 7)
})
