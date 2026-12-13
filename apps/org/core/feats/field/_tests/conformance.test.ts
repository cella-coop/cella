// Field's conformance: its guards are those its driver lists, from rules;
// its WHENs are its rules, compiled, token for token and in order; and
// over generated states, the compiled SQL, run by Postgres, refuses and
// allows as `decide` does in TypeScript, by the same rule (core db's
// suite). Run by `cella test conformance field`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Defining, type Filling } from '../shared/models/index.ts'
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

test('every guard field registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'field'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// States near one each lets stand: a define naming a circle, a kind a
// field socket plugs, a type of core's, and the field the write made; a fill on a record of a kind
// that plugs the field socket.
const near = {
  'field:field:define': {
    fitting: { circle: 'web', socket: 'tasks', type: 'number', made: 'fd-0001' } satisfies Defining,
    others: { socket: [null], type: ['percent', 'date'], made: [null] },
    absent: { circle: null },
  },
  'field:value:fill': {
    fitting: { socket: 'tasks' } satisfies Filling,
    others: { socket: [null] },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
