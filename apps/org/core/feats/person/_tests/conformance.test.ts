// Person's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { caseWhens, disagreeing, judging, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Enrolling, type Forgetting, type Profiling, type Revoking } from '../shared/models/index.ts'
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

test('every guard person registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'person'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// What an erasure erases and restricts is JSON, which its guard compares
// as jsonb by a sqlOnly rule: one JSON has many texts, `[ "contact" ]` as
// `["contact"]`; the forget guard lets either stand, and refuses one that
// erases or restricts anything else.
test('what an erasure erases and restricts, the guard compares as jsonb', async () => {
  const mine = rules.filter((r) => r.on.includes('person:person:forget'))
  const at = mine.flatMap((r, i) => ('sqlOnly' in r ? [i] : []))
  const written = caseWhens(sql, 'person.forgets') ?? []
  assert.deepEqual(at.map((i) => written[i]), ['p.erased IS DISTINCT FROM \'["contact"]\'::jsonb OR p.restricted IS DISTINCT FROM \'[]\'::jsonb'])
  const forgets = (erased: string, restricted: string) =>
    judging(db, 'person.forgets', camille, `{"erasure": {"$erasure": {"subject": "${camille}", "erased": ${erased}, "restricted": ${restricted}}}}`)
  await db.query('BEGIN')
  try {
    assert.equal(await forgets('[ "contact" ]', '[ ]'), null)
    assert.equal(await forgets('["contact"]', '[]'), null)
    assert.equal(await forgets('["contact", "profile"]', '[]'), 'a person erases their contact details alone')
    assert.equal(await forgets('["contact"]', '["contact"]'), 'a person erases their contact details alone')
  } finally {
    await db.query('ROLLBACK')
  }
})

const [camille, hugo] = ['camille@lanterne.example', 'hugo@lanterne.example']
const [laptop, phone] = ['aa'.repeat(32), 'bb'.repeat(32)]
const today = day('2026-10-24')
const yesterday = day('2026-10-23')

// States near one each command's guard lets stand. The notary sets an
// actor for every guard it runs, so none is null.
const near = {
  'person:person:profile': {
    fitting: { person: camille, actor: camille } satisfies Profiling,
    others: { actor: [hugo] },
    absent: { person: null },
  },
  'person:person:forget': {
    fitting: { subject: camille, actor: camille } satisfies Forgetting,
    others: { subject: [null, hugo], actor: [hugo] },
  },
  'person:device:enrol': {
    fitting: { address: camille, key: phone, holder: camille, enrolled: today, enrolledBy: laptop, actor: camille, device: laptop, today } satisfies Enrolling,
    others: { address: [null, hugo], holder: [hugo], enrolled: [yesterday], enrolledBy: [null, phone], device: [null, phone], actor: [hugo] },
    absent: { key: null, holder: null, enrolled: null, enrolledBy: null },
  },
  'person:device:revoke': {
    fitting: { key: phone, holder: camille, revoked: today, actor: camille, today } satisfies Revoking,
    others: { holder: [hugo], revoked: [null, yesterday], actor: [hugo] },
    absent: { key: null, holder: null, revoked: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
