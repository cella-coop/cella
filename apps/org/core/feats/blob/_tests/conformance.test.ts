// Blob's conformance: its one guard is one its driver lists, from rules;
// its WHENs are its rules, compiled, token for token and in order; and
// over generated states, the compiled SQL, run by Postgres, refuses and
// allows as `decide` does in TypeScript, by the same rule (core db's
// suite). Run by `cella test conformance blob`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Attaching } from '../shared/models/index.ts'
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

test('every guard blob registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'blob'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// States near one an attach lets stand: a record of a kind that takes
// attachments, and the attachment the write left on it.
const near = {
  'blob:attachment:attach': {
    fitting: { socket: 'workers', attached: 'at-0001' } satisfies Attaching,
    others: { socket: [null], attached: [null] },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
