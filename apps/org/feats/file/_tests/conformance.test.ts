// File's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Evolved, type Storing } from '../shared/models/index.ts'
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

test('every guard file registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'file'`)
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

// States near one each command's guard lets stand: a file of the coop's
// own, uploaded by its actor today with its bytes.
const fitting: Storing = {
  named: 'fi-0001',
  id: 'fi-0001',
  uploader: sofia,
  uploaded: today,
  class: 'none',
  subject: null,
  bytes: '25504446',
  namedClass: 'none',
  namedSubject: null,
  actor: sofia,
  today,
}
const near: Record<string, Parameters<typeof vary<Storing>>[0]> = {
  'file:file:upload': {
    fitting,
    others: { named: [null, 'fi-0002'], uploader: [hugo], uploaded: [day('2026-10-23')], actor: [null, hugo], class: ['payroll'], subject: [hugo], bytes: [null] },
    absent: { id: null, uploader: null, uploaded: null, class: null, subject: null, bytes: null },
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on two files:
// the coop's own, stored in the open, and hugo's payroll file, erased.
const payrollName = { $commit: 'a1'.repeat(32) }
const payrollHash = { $commit: 'b2'.repeat(32) }
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'stored',
      n: 1,
      actor: sofia,
      date: today,
      p: { file: 'fi-1', blob: 'bl-1', class: 'none', type: 'text/plain', size: 5, name: 'minutes.pdf', bytes: 'aGVsbG8=' },
    },
  },
  {
    v: 1,
    event: {
      type: 'stored',
      n: 2,
      actor: sofia,
      date: today,
      p: { file: 'fi-2', blob: 'bl-2', class: 'payroll', subject: hugo, type: 'application/pdf', size: 12345, name: payrollName, hash: payrollHash },
    },
  },
  { v: 1, event: { type: 'erased', n: 3, subject: hugo, classes: ['payroll'] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Evolved>())
  const files = replays({ versions, upcasters, fold }, log)
  assert.equal(files.get('fi-1')?.name, 'minutes.pdf')
  const taken = files.get('fi-2')?.name
  assert.equal(typeof taken === 'object' ? taken.commitment : taken, null)
})
