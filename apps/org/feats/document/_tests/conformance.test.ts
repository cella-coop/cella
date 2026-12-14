// Document's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance document`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Adopting, type Generating, type Handmade } from '../shared/models/index.ts'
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

const days = [day('2026-12-20'), day('2027-01-01'), day('2027-02-01')]
const handmade = { fitting: { generated: null } satisfies Handmade, others: { generated: ['statutes'] } }

// States near one each command's guard lets stand: the statutes'
// generated version reading the day its motion's change applies, and a
// document no policy generates.
const near = {
  'document:document:generate': {
    fitting: { generated: 'statutes', cited: null, version: 'statutes-v3', day: days[1], reads: days[1] } satisfies Generating,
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
  fitting: { receipt: 7, version: 'statutes-v3' } satisfies Adopting,
  others: { receipt: [null], version: [null] },
  absent: { receipt: null, version: null },
}

const states = (fn: string) => (op: string) =>
  vary((fn === 'document.adopts' ? adopting : near[op as keyof typeof near]) as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states(g.fn)), [], g.fn)
  }
})
