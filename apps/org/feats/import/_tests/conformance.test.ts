// Import's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance import`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Evolved, type Judged } from '../shared/models/index.ts'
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

test('every guard import registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'import'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})


const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')

// States near one each command's guard lets stand: a run of members
// recorded by its actor today, as the write names it.
const fitting: Judged = {
  named: 'im-0001',
  id: 'im-0001',
  actor: sofia,
  day: today,
  kind: 'members',
  dry: false,
  settled: 3,
  refused: 1,
  namedKind: 'members',
  namedDry: false,
  namedSettled: 3,
  namedRefused: 1,
  writer: sofia,
  today,
}
const near: Record<string, Parameters<typeof vary<Judged>>[0]> = {
  'import:run:record': {
    fitting,
    others: {
      named: [null, 'im-0002'],
      actor: [hugo],
      day: [day('2026-10-23')],
      writer: [null, hugo],
      namedKind: [null, 'contacts'],
      namedDry: [null, true],
      namedSettled: [null, 4],
      namedRefused: [null, 0],
    },
    absent: { id: null, actor: null, day: null, kind: null, dry: null, settled: null, refused: null },
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on two runs: a
// members import with one refused line, and a dry run of contacts.
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'recorded',
      n: 1,
      run: {
        id: 'im-1',
        kind: 'members',
        name: 'members.csv',
        actor: sofia,
        day: today,
        dry: false,
        settled: 3,
        refused: 1,
        lines: [
          { line: 1, label: 'Ada Lovelace', op: 'contact:contact:add', state: 'settled', entry: 101 },
          { line: 2, label: 'Hugo Lefèvre', op: 'contact:contact:add', state: 'settled', entry: 102 },
          { line: 3, label: 'Inès Haddad', op: 'contact:contact:add', state: 'settled', entry: 103 },
          { line: 4, label: 'no email', op: 'contact:contact:add', state: 'refused', reason: 'no email' },
        ],
      },
    },
  },
  {
    v: 1,
    event: {
      type: 'recorded',
      n: 2,
      run: {
        id: 'im-2',
        kind: 'contacts',
        name: 'contacts.csv',
        actor: sofia,
        day: today,
        dry: true,
        settled: 2,
        refused: 0,
        lines: [
          { line: 1, label: 'Atelier', op: 'contact:contact:add', state: 'settled' },
          { line: 2, label: 'Studio', op: 'contact:contact:add', state: 'settled' },
        ],
      },
    },
  },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.run.id, evolve(m.get(e.run.id) ?? null, e)), new Map<string, Evolved>())
  const runs = replays({ versions, upcasters, fold }, log)
  assert.equal(runs.get('im-1')?.settled, 3)
  assert.equal(runs.get('im-2')?.dry, true)
})
