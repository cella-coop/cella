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
import { rules, type Erasing } from '../shared/models/index.ts'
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

test('every guard contact registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'contact'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// What an erasure erased is JSON, which its guard compares as jsonb by
// sqlOnly rules: one JSON has many texts, `[ "contact" ]` as `["contact"]`.
// The guard lets an erasure of the contact's data stand, however its JSON
// is written, and refuses one erasing anything else.
test('what an erasure erased, the guard compares as jsonb', async () => {
  const at = rules.flatMap((r, i) => ('sqlOnly' in r ? [i] : []))
  const written = caseWhens(sql, 'contact.erases') ?? []
  assert.deepEqual(at.map((i) => written[i]), ['p.erased IS DISTINCT FROM \'["contact"]\'::jsonb', 'p.forgot IS DISTINCT FROM \'["contact"]\'::jsonb'])
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO person.person (address, name) VALUES ('ada@lanterne.example', 'Ada Lovelace') ON CONFLICT DO NOTHING`)
    await db.query(`INSERT INTO contact.contact (id, kind, person) VALUES ('ada-lovelace', 'person', 'ada@lanterne.example')`)
    const erases = async (erased: string, forgot: string) =>
      (
        await db.query<{ verdict: string | null }>(
          `SELECT contact.erases($1) AS verdict`,
          [`{"contact": "ada-lovelace", "erasure": {"$erasure": {"subject": "ada-lovelace", "erased": ${erased}}}, "details": {"$erasure": {"subject": "ada@lanterne.example", "erased": ${forgot}}}}`],
        )
      ).rows[0].verdict
    assert.equal(await erases('[ "contact" ]', '[ "contact" ]'), null)
    assert.equal(await erases('["contact"]', '["contact"]'), null)
    assert.equal(await erases('["profile"]', '["contact"]'), 'the erasure is not of the contact\'s data: erase the contact\'s own contact data')
    assert.equal(await erases('["contact"]', '["contact", "profile"]'), 'the erasure is not of its core person\'s contact details: erase them with it')
  } finally {
    await db.query('ROLLBACK')
  }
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
