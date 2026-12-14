// Import's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance import`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Judged } from '../shared/models/index.ts'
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


const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')

// States near one each command's guard lets stand: a run of members
// recorded by its actor today, as the write names it.
const fitting: Judged = {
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

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
