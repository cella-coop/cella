// Motion-returns' conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order; and over generated
// states, the compiled SQL, run by Postgres, refuses and allows as
// `decide` does in TypeScript, by the same rule (core db's suite). Run by
// `cella test conformance motion-returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Adopting, type Approving } from '../shared/models/index.ts'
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

test('every guard motion-returns registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'motion-returns'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// States near one each command's guard lets stand.
const approving: Parameters<typeof vary<Approving>>[0] = { fitting: { id: 'mo-1' }, others: {}, absent: { id: null } }
const near: Record<string, Parameters<typeof vary<Approving>>[0] | Parameters<typeof vary<Adopting>>[0]> = {
  'returns:distribution:approve': approving,
  'returns:distribution:distribute': approving,
  'returns:part:employ': approving,
  'returns:terms:adopt': {
    fitting: { id: 'mo-1', motion: 'mo-1', kind: 'rule', action: 'policy' },
    others: { motion: [null, 'mo-2'], kind: [null, 'mandate'], action: [null, 'end'] },
    absent: { id: null },
  },
}

const states = (op: string) => vary(near[op] as Parameters<typeof vary<object>>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
