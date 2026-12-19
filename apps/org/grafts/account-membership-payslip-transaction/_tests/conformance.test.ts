// Account-membership-payslip-transaction's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule and in the same
// words, each guard's THENs its rules' words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run
// by `cella test conformance account-membership-payslip-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { rules, type Planning } from '../shared/models/index.ts'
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

test('every guard account-membership-payslip-transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'account-membership-payslip-transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const days = [day('2026-10-23'), day('2026-10-24')]

// States near one each command's guard lets stand.
const near = {
  'account:capital:spread': {
    fitting: {
      member: sofia,
      instalments: 4,
      called: sofia,
      unpaid: 10000,
      limit: 10,
      allowed: 10,
      plan: sofia,
      since: days[1],
      planned: 4,
      each: 2500,
      share: 2500,
      prior: 0,
      withheld: 0,
      actor: sofia,
      today: days[1],
      allows: '"A member may pay their shares in at most 10 monthly instalments."',
    } satisfies Planning,
    others: {
      member: [null, hugo],
      instalments: [null, 12],
      called: [null],
      unpaid: [null, 0],
      limit: [null],
      allowed: [2],
      plan: [null],
      since: [null, days[0]],
      planned: [3],
      each: [2400],
      share: [2400],
      prior: [1],
      withheld: [1],
      actor: [null, hugo],
      allows: [null, 't-2021 allow at most 10'],
    },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 600, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Account-membership-payslip-transaction's fixture log: each of its
// domain events at every version, from 1 to its latest, as the log wrote
// it: a member spreads, a run's payment withholds, then the member is
// erased.
const lea = 'lea@lanterne.example'
const commit = (n: number) => ({ commitment: 'ab'.repeat(32), n })
const log: Written<Event>[] = [
  { v: 1, event: { type: 'spread', n: 1, member: lea, instalments: 4, currency: 'EUR', since: '2042-01-02', each: commit(1) } },
  { v: 1, event: { type: 'withheld', n: 2, month: '2042-01', entry: 'je-2', withheld: [{ member: lea, amount: commit(2) }], paid: [{ member: lea, amount: commit(2) }] } },
  { v: 1, event: { type: 'erased', n: 3, member: lea } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((s, e) => evolve(s, e, 'EUR'), empty())
  const state = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...state.plans.values()], [{ member: lea, instalments: 4, currency: 'EUR', since: '2042-01-02', prior: 0, each: { commitment: null, n: 1 } }])
  assert.deepEqual([...state.withheld.values()], [{ month: '2042-01', member: lea, currency: 'EUR', entry: 'je-2', amount: { commitment: null, n: 2 } }])
  assert.deepEqual([...state.paid.values()], [{ entry: 'je-2', member: lea, currency: 'EUR', via: 'pay', committed: { commitment: null, n: 2 } }])
})
