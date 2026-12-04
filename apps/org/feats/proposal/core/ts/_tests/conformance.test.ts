// Proposal's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Commented, type Proposed } from '../src/models/index.ts'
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

test('every guard proposal registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'proposal'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const lastWeek = day('2026-10-20')
const yesterday = day('2026-10-23')
const [h1, h2] = ['a1'.repeat(32), 'b2'.repeat(32)]

// States near one each command's guard lets stand.
const fitting: Proposed = {
  id: 'p-1',
  state: 'draft',
  created: lastWeek,
  circle: 'assembly',
  joint: null,
  opened: null,
  ended: null,
  motion: null,
  adopted: null,
  inCircle: null,
  byJoint: null,
  revision: null,
  hash: null,
  opens: null,
  ends: null,
  joins: null,
  byMotion: null,
  adopts: null,
  drafter: null,
  circled: null,
  saved: null,
  savedHash: null,
  revised: null,
  text: null,
  prior: null,
  revisions: [],
  known: null,
  added: null,
  actor: sofia,
  today,
}
const absent = { id: null, state: null, created: null, circle: null, joint: null, opened: null, ended: null, motion: null, adopted: null }
type Near<S extends object> = Parameters<typeof vary<S>>[0]

const proposed: Record<string, Near<Proposed>> = {
  'proposal:proposal:draft': {
    fitting: { ...fitting, created: today, inCircle: 'assembly', drafter: sofia },
    others: {
      state: ['open'],
      created: [yesterday],
      inCircle: [null, 'finance'],
      byJoint: ['finance'],
      joint: ['finance', 'treasurer'],
      circled: ['finance'],
      drafter: [null],
    },
    absent,
  },
  'proposal:body:save': { fitting, others: { state: ['open', 'adopted', 'withdrawn'] }, absent },
  'proposal:proposal:revise': {
    fitting: { ...fitting, revision: 2, hash: h1, saved: 2, savedHash: h1, revised: today, text: h1, prior: h2 },
    others: {
      state: ['open', 'adopted', 'withdrawn'],
      revision: [null],
      saved: [null],
      hash: [null, h2],
      revised: [yesterday],
      prior: [null, h1],
    },
    absent,
  },
  'proposal:proposal:publish': {
    fitting: { ...fitting, state: 'open', opened: today, opens: today, revisions: [{ n: 1 }] },
    others: { state: ['draft', 'withdrawn'], opens: [null, yesterday], opened: [yesterday], revisions: [[], [{ n: 1 }, { n: 2 }]] },
    absent,
  },
  'proposal:proposal:withdraw': {
    fitting: { ...fitting, state: 'withdrawn', opened: yesterday, ended: today, ends: today },
    others: { state: ['open', 'adopted'], ends: [null, yesterday], ended: [yesterday] },
    absent,
  },
  'proposal:author:add': {
    fitting: { ...fitting, known: hugo, joins: today, added: today },
    others: { state: ['open', 'adopted', 'withdrawn'], known: [null], joins: [null], added: [null, yesterday] },
    absent,
  },
  'proposal:proposal:adopt': {
    fitting: { ...fitting, state: 'adopted', opened: yesterday, ended: today, motion: 'm-1', adopted: 2, byMotion: 'm-1', revision: 2, adopts: today },
    others: { state: ['draft', 'open', 'withdrawn'], adopts: [null], ended: [yesterday], motion: ['m-2'], byMotion: [null], adopted: [1], revision: [null] },
    absent,
  },
}

const comment: Commented = {
  comment: 7,
  grandparent: null,
  stranger: null,
  author: sofia,
  proposal: 'p-1',
  parent: 3,
  text: 'Agreed, @[hugo@lanterne.example].',
  named: 'p-1',
  namedParent: 3,
  namedText: 'Agreed, @[hugo@lanterne.example].',
  emoji: null,
  turned: null,
  reacted: false,
  reactions: 'on',
  actor: sofia,
}
const gone = { comment: null, author: null, proposal: null, parent: null, text: null }
const threaded: Record<string, Near<Commented>> = {
  'proposal:comment:post': {
    fitting: comment,
    others: {
      grandparent: [1],
      stranger: ['nobody@lanterne.example'],
      actor: [null, hugo],
      named: [null, 'p-2'],
      namedParent: [null, 2],
      namedText: ['Agreed.'],
    },
    absent: gone,
  },
  'proposal:comment:resolve': { fitting: { ...comment, parent: null }, others: { parent: [3] }, absent: gone },
  'proposal:comment:react': {
    fitting: { ...comment, emoji: '👍', turned: true, reacted: true },
    others: { emoji: [null, '👎', '🎉'], reactions: ['off', null], turned: [null, false], reacted: [false] },
    absent: gone,
  },
}

const states = (op: string) => vary((proposed[op] ?? threaded[op]) as Near<object>, 600, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})
