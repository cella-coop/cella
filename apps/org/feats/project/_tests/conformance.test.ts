// Project's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Budgeting, type Posting, type Reacting, type Resolving } from '../shared/models/index.ts'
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

test('every guard project registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'project'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one each command's guard lets stand.
const near = {
  'project:project:budget': {
    fitting: { id: 'website', budget: 1500000, amount: 1500000 } satisfies Budgeting,
    others: { budget: [null, 900000], amount: [null, 900000] },
    absent: { id: null, budget: null },
  },
  'project:comment:post': {
    fitting: { comment: 12, author: sofia, project: 'website', parent: 7, text: 'Looks right.', above: null, named: 'website', answers: 7, wrote: 'Looks right.', actor: sofia } satisfies Posting,
    others: { above: [3], author: [hugo], actor: [null, hugo], project: ['launch'], parent: [null, 9], answers: [null], text: ['Looks wrong.'] },
    absent: { comment: null, author: null, project: null, parent: null, text: null, above: null },
  },
  'project:comment:resolve': {
    fitting: { comment: 7, parent: null } satisfies Resolving,
    others: { parent: [3] },
    absent: { comment: null, parent: null },
  },
  'project:comment:react': {
    fitting: { comment: 7, emoji: '🎉', turned: true } satisfies Reacting,
    others: { emoji: [null, '🔥', '👍'], turned: [null, false] },
    absent: { comment: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
