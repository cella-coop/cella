// Returns' conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Adopting, type Distributing } from '../shared/models/index.ts'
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

const today = day('2026-03-10')
const earlier = day('2026-03-02')

// States near one each command's guard lets stand.
const fitting: Distributing = { id: 'rd-2025', approved: null, distributed: null, end: day('2026-01-01'), surplus: 4000000, amount: 4000000, today }
const absent = { id: null, approved: null, distributed: null, end: null, surplus: null }
const near = {
  'returns:distribution:draft': { fitting, others: { approved: [earlier], surplus: [3000000], amount: [null, 3000000] }, absent },
  'returns:distribution:approve': {
    fitting: { ...fitting, approved: today },
    others: { approved: [null, earlier], end: [day('2027-01-01')] },
    absent,
  },
  'returns:distribution:distribute': {
    fitting: { ...fitting, approved: earlier, distributed: today },
    others: { approved: [null], distributed: [null, earlier] },
    absent,
  },
  'returns:part:employ': { fitting: { ...fitting, approved: earlier, distributed: earlier }, others: { distributed: [null] }, absent },
  'returns:terms:adopt': {
    fitting: { id: 'm-2026-013-1', adopted: today, terms: 'm-2026-013-1', today } satisfies Adopting,
    others: { adopted: [earlier], terms: [null, 'm-2026-014-1'] },
    absent: { id: null, adopted: null },
  },
}

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
