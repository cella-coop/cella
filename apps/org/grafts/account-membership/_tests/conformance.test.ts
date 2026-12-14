// Account-membership's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule (core db's suite). Run
// by `cella test conformance account-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Freezing } from '../shared/models/rules.ts'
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

test('every guard account-membership registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'account-membership'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// States near one each command's guard lets stand.
const fitting: Freezing = { member: 'hugo@lanterne.example', status: 'exited', exit: 'withdrew' }
const others = { status: ['active', 'suspended'], exit: [null, 'excluded'] } as const
const absent = { member: null, status: null, exit: null }
const near: Record<string, Parameters<typeof vary<Freezing>>[0]> = {
  'account:account:freeze': { fitting: { ...fitting, exit: 'excluded' }, others, absent },
  'account:own:freeze': { fitting, others, absent },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
