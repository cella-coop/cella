// Transaction's conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the
// same rule and in the same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { replays, type Written } from '@cella/org-models'
import { base, disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Committed, type Correcting, type Event, type Journal, type Paying } from '../shared/models/index.ts'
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

test('every guard transaction registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'transaction'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// States near one each command's guard lets stand: a payment's entry
// naming its amount, and a correction of the entry the payload names.
const near = {
  'transaction:transaction:pay': {
    fitting: { entry: 'je-0042', id: 'je-0042', amount: 18000, supplier: '401', bank: '512' } satisfies Paying,
    others: { entry: [null, 'je-9999'], amount: [null] },
    absent: { id: null },
  },
  'transaction:transaction:adjust': {
    fitting: { entry: 'je-0043', id: 'je-0043', corrects: 'je-0042', named: 'je-0042', latest: null, base: null } satisfies Correcting,
    others: { entry: [null, 'je-9999'], corrects: [null, 'je-0041'], named: [null, 'je-0041'] },
    absent: { id: null, corrects: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

const sofia = 'sofia@lanterne.example'

// Each domain event at every version, v1 for each today, on a journal:
// an entry posted, a correction of it, an entry with a person's figure,
// and that person's books data erased.
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'posted',
      n: 1,
      entry: 'je-0001',
      corrects: null,
      posting: {
        date: '2026-11-01',
        label: 'Office rent',
        currency: 'EUR',
        lines: [
          { account: '606', side: 'debit', cents: 60100 },
          { account: '512', side: 'credit', cents: 60100 },
        ],
      },
    },
  },
  {
    v: 1,
    event: {
      type: 'posted',
      n: 2,
      entry: 'je-0002',
      corrects: 'je-0001',
      posting: {
        date: '2026-11-02',
        label: 'Office rent, corrected',
        currency: 'EUR',
        lines: [
          { account: '512', side: 'debit', cents: 60100 },
          { account: '606', side: 'credit', cents: 60100 },
        ],
      },
    },
  },
  {
    v: 1,
    event: {
      type: 'posted',
      n: 3,
      entry: 'je-0003',
      corrects: null,
      posting: {
        date: '2026-11-05',
        label: 'November payroll',
        currency: 'EUR',
        lines: [
          { account: 'wages', side: 'debit', cents: 50000 },
          { account: '512', side: 'credit', cents: 50000 },
          { account: 'wages', side: 'debit', person: sofia, cents: { $commit: 'e5'.repeat(32) } },
        ],
      },
    },
  },
  { v: 1, event: { type: 'erased', n: 4, person: sofia } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((j, e) => evolve(j, e, base), { entries: new Map(), last: 0, commitments: [] } as Journal)
  const journal = replays({ versions, upcasters, fold }, log)
  const line = journal.entries.get('je-0003')?.lines.find((l) => l.person === sofia)
  assert.equal(journal.entries.get('je-0002')?.corrects, 'je-0001')
  assert.equal((line?.amount as Committed | null)?.commitment, null)
})
