// Account-membership-returns-transaction's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule and in the same
// words, each guard's THENs its rules' words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run
// by `cella test conformance account-membership-returns-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { rules, type Employing } from '../shared/models/index.ts'
import { empty, evolve, upcasters, versions, type Event } from '../shared/models/evolve.ts'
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

test('every guard account-membership-returns-transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'account-membership-returns-transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const days = [day('2031-06-01'), day('2031-06-02')]

// States near one each command's guard lets stand.
const near = {
  'returns:part:employ': {
    fitting: {
      member: sofia,
      entry: 'en-0001',
      split: sofia,
      shares: 3,
      capital: 7500,
      until: days[0],
      credit: sofia,
      credited: 'en-0001',
      bought: 3,
      amount: 7500,
      blocked: days[0],
      account: '101301',
      holder: sofia,
      parent: '1013',
      under: '1013',
      frozen: false,
      distribution: '2030',
      credits: '101301',
      workShare: '424',
    } satisfies Employing,
    others: {
      split: [null],
      distribution: [null, '2031'],
      credit: [null],
      credited: [null, 'en-0002'],
      bought: [null, 2],
      amount: [7000],
      blocked: [days[1]],
      account: [null],
      holder: [null, hugo],
      parent: [null, '1012'],
      under: ['1012'],
      frozen: [true],
    },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 600, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Account-membership-returns-transaction's fixture log: each of its
// domain events at every version, from 1 to its latest, as the log wrote
// it: a part employed, then its member erased.
const lea = 'lea@lanterne.example'
const commit = (n: number) => ({ commitment: 'ab'.repeat(32), n })
const log: Written<Event>[] = [
  { v: 1, event: { type: 'employed', n: 1, distribution: '2041', member: lea, account: '101309', currency: 'EUR', until: '2047-06-01', entry: 'je-1', shares: commit(1), amount: commit(1) } },
  { v: 1, event: { type: 'erased', n: 2, member: lea } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((s, e) => evolve(s, e), empty())
  const credits = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...credits.values()], [
    { distribution: '2041', member: lea, account: '101309', currency: 'EUR', until: '2047-06-01', entry: 'je-1', shares: { commitment: null, n: 1 }, amount: { commitment: null, n: 1 } },
  ])
})
