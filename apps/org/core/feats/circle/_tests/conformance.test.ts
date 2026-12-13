// Circle's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Enabling, type Hiding, type Installing, type Retiring, type Showing, type Viewing } from '../shared/models/index.ts'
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

// The guard of enabling attaches to a feat's op as the feat registers its
// power, and this database holds core alone: one feat's power is
// registered here, and rolled back, so it attaches as it would.
test('every guard circle registers is listed, from rules or sqlOnly', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO cella.power (op, power, amount, owner) VALUES ('probe:thing:make', 'make-things', NULL, 'probe')`)
    const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'circle'`)
    assert.deepEqual(unlisted(rows, guards), [])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

// States near one each command's guard lets stand: a row set as the
// payload says, from what it was.
const types = { boolean: ['string', null], was: ['number', null] }
const showing = {
  fitting: { shownType: 'boolean', wasType: 'boolean', shown: true, was: false, held: true } satisfies Showing,
  others: { shownType: types.boolean, wasType: types.was, shown: [false], was: [true], held: [false] },
}
const hiding = {
  fitting: { hiddenType: 'boolean', wasType: 'boolean', hidden: true, was: false, held: true } satisfies Hiding,
  others: { hiddenType: types.boolean, wasType: types.was, hidden: [false], was: [true], held: [false] },
}
const enabling = {
  fitting: { enabledType: 'boolean', wasType: 'boolean', enabled: true, was: false, held: true } satisfies Enabling,
  others: { enabledType: types.boolean, wasType: types.was, enabled: [false], was: [true], held: [false] },
}
const near = {
  'circle:group:show': showing,
  'circle:circle:show': showing,
  'circle:item:hide': hiding,
  'circle:circle:hide-item': hiding,
  'circle:feature:enable': enabling,
  'circle:circle:enable': enabling,
  'circle:view:save': {
    fitting: { circle: 'finance', specType: 'object', publishedType: 'boolean' } satisfies Viewing,
    others: { specType: ['array', null], publishedType: ['string', null] },
    absent: { circle: null },
  },
  'circle:circle:install': {
    fitting: { featsType: 'array', wasType: 'array' } satisfies Installing,
    others: { featsType: ['string', null], wasType: ['object', null] },
  },
  'circle:circle:retire': {
    fitting: { featsType: 'array', graftsType: 'array', wasType: 'array' } satisfies Retiring,
    others: { featsType: ['string', null], graftsType: ['object', null], wasType: ['object', null] },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
