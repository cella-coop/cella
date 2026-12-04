// Contact's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance contact`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { caseWhens, disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Erasing } from '../src/models/index.ts'
import { guards } from '../src/drivers/rules.ts'

const dir = new URL('../../sql/', import.meta.url)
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

test('every guard contact registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'contact'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// What an erasure erased is JSON, which its guard compares as jsonb by
// sqlOnly rules: one JSON has many texts, `[ "contact" ]` as `["contact"]`.
test('what an erasure erased, the guard compares as jsonb', async () => {
  const at = rules.flatMap((r, i) => ('sqlOnly' in r ? [i] : []))
  const written = caseWhens(sql, 'contact.erases') ?? []
  assert.deepEqual(at.map((i) => written[i]), ['p.erased IS DISTINCT FROM \'["contact"]\'::jsonb', 'p.forgot IS DISTINCT FROM \'["contact"]\'::jsonb'])
  const { rows } = await db.query<{ same: boolean }>(`SELECT '[ "contact" ]'::jsonb IS NOT DISTINCT FROM '["contact"]'::jsonb AS same`)
  assert.equal(rows[0].same, true)
})

// States near one each command's guard lets stand: a person's contact,
// erased with their core person's contact details.
const fitting: Erasing = {
  id: 'ada-lovelace',
  kind: 'person',
  person: 'ada@lanterne.example',
  subject: 'ada-lovelace',
  details: 'ada@lanterne.example',
}
const absent = { id: null, kind: null, person: null }
const near: Record<string, Parameters<typeof vary<Erasing>>[0]> = {
  'contact:contact:erase': {
    fitting,
    others: {
      kind: ['company'],
      subject: [null, 'atelier'],
      details: [null, 'hugo@lanterne.example'],
    },
    absent,
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
