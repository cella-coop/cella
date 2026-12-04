// Task's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Posting, type Reacting, type Resolving } from '../src/models/index.ts'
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

test('every guard task registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'task'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})


const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one each command's guard lets stand: a reply to a root,
// posted by its author as the payload names it; a root resolved; and a
// reaction turned on in a circle that allows them.
const near = {
  'task:comment:post': {
    fitting: {
      id: 7,
      above: null,
      unknown: null,
      author: sofia,
      task: 'tk-0001',
      parent: 3,
      text: 'Ready for review, @[hugo]',
      mentions: `["${hugo}"]`,
      namedTask: 'tk-0001',
      namedParent: 3,
      namedText: 'Ready for review, @[hugo]',
      namedMentions: `["${hugo}"]`,
      actor: sofia,
    } satisfies Posting,
    others: {
      above: [1],
      unknown: ['nobody@lanterne.example'],
      author: [hugo],
      actor: [null, hugo],
      namedTask: [null, 'tk-0002'],
      namedParent: [null, 4],
      namedText: ['Ready'],
      namedMentions: ['[]'],
    },
    absent: { id: null, above: null, author: null, task: null, parent: null, text: null, mentions: '[]' },
  },
  'task:comment:resolve': {
    fitting: { id: 3, parent: null } satisfies Resolving,
    others: { parent: [1] },
    absent: { id: null, parent: null },
  },
  'task:comment:react': {
    fitting: { id: 7, emoji: '👍', reactions: 'on', turned: true, reacted: true } satisfies Reacting,
    others: { emoji: [null, '🦄'], reactions: [null, 'off'], turned: [null, false], reacted: [false] },
    absent: { id: null, reactions: null, reacted: false },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
