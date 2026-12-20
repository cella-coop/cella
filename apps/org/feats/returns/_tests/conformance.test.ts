// Returns' conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { empty, evolve, partKey, rules, upcasters, versions, type Adopting, type Distributing, type Event, type Evolved } from '../shared/models/index.ts'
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

test('every guard returns registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'returns'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const today = day('2026-03-10')
const earlier = day('2026-03-02')

// States near one each command's guard lets stand.
const fitting: Distributing = {
  named: 'rd-2025',
  year: 2025,
  id: 'rd-2025',
  approved: null,
  distributed: null,
  end: day('2026-01-01'),
  surplus: 4000000,
  amount: 4000000,
  today,
  percents: null,
  shared: null,
  off: null,
}
const absent = { id: null, approved: null, distributed: null, end: null, surplus: null }
const named = { named: [null, 'rd-2024'], year: [null, 2024] }
const near = {
  'returns:distribution:draft': { fitting, others: { ...named, approved: [earlier], surplus: [3000000], amount: [null, 3000000] }, absent },
  'returns:distribution:approve': {
    fitting: { ...fitting, approved: today },
    others: { ...named, approved: [null, earlier], end: [day('2027-01-01')] },
    absent,
  },
  'returns:distribution:distribute': {
    fitting: { ...fitting, approved: earlier, distributed: today },
    others: { ...named, approved: [null], distributed: [null, earlier] },
    absent,
  },
  'returns:part:employ': { fitting: { ...fitting, approved: earlier, distributed: earlier }, others: { ...named, distributed: [null] }, absent },
  'returns:terms:adopt': {
    fitting: { policy: 'returns/2026-13', id: 'm-2026-013-1', adopted: today, terms: 'm-2026-013-1', today, weighed: null, governs: null } satisfies Adopting,
    others: { policy: [null, 'returns/2026-14'], adopted: [earlier], terms: [null, 'm-2026-014-1'] },
    absent: { id: null, adopted: null },
  },
}

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on one year's
// split: terms adopted, drafted, approved with two workers' parts, one
// by salary and one by hours, distributed, then one worker erased.
const [salaried, hourly] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const quantity = { $commit: 'a1'.repeat(32) }
const amount = { $commit: 'b2'.repeat(32) }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'adopted', n: 1, policy: 'returns/2026-1', terms: 'returns-2026-1', adopted: '2026-01-01' } },
  {
    v: 1,
    event: { type: 'drafted', n: 2, distribution: 'rd-2026', year: 2026, currency: 'EUR', surplus: 4000000, percents: [6000, 1500, 1500, 1000] },
  },
  {
    v: 1,
    event: {
      type: 'approved',
      n: 3,
      distribution: 'rd-2026',
      date: '2026-04-01',
      parts: [
        { worker: salaried, basis: 'salary', paid_in: 'EUR', quantity, amount },
        { worker: hourly, basis: 'hours', paid_in: null, quantity, amount },
      ],
    },
  },
  { v: 1, event: { type: 'distributed', n: 4, distribution: 'rd-2026', date: '2026-04-02' } },
  { v: 1, event: { type: 'erased', n: 5, worker: salaried } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]): Evolved => events.reduce((s, e) => evolve(s, e), empty())
  const state = replays({ versions, upcasters, fold }, log)
  assert.equal(state.distributions.get('rd-2026')?.distributed, '2026-04-02')
  assert.equal(state.parts.get(partKey('rd-2026', salaried, 'salary'))?.quantity?.commitment, null)
})
