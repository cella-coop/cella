// Motion's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule and in the same words (core db's suite),
// each THEN its rule's words compiled. Several guards judge one
// command here, so each is held to the rules it names; and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary, type Guard } from '@cella/org-db'
import {
  empty,
  evolve,
  rules,
  upcasters,
  versions,
  type Adopting,
  type Authoring,
  type Balloting,
  type Citing,
  type Closing,
  type Deciding,
  type Ending,
  type Event,
  type Mandating,
  type Evolved,
  type Posting,
  type Proposing,
  type Rolled,
  type Sealing,
  type Standing,
} from '../shared/models/index.ts'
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

const ruled = guards.filter((g) => 'on' in g)

test('every guard motion registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'motion'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const [yesterday, today, tomorrow] = [day('2026-10-23'), day('2026-10-24'), day('2026-10-25')]

// States near one each guard lets stand, its own for each command.
const near =
  <S extends object>(n: Parameters<typeof vary<S>>[0]) =>
  (op: string): S[] =>
    vary(n, 400, seedOf(op))

const adopting: Adopting = {
  which: 'mo-1',
  numbered: 1,
  id: 'mo-1',
  circle: 'assembly',
  step: 1,
  action: 'policy',
  asked: 'rule',
  worded: 'h1',
  starts: today,
  until: null,
  protects: null,
  defaults: null,
  replacing: null,
  policy: 'po-1',
  of: 'assembly',
  kind: 'rule',
  motion: 'mo-1',
  number: 1,
  hash: 'h1',
  hex: 'ab',
  adopted: today,
  applies: today,
  ends: null,
  replaces: null,
  protected: null,
  takes: null,
  named: 'po-1',
  committed: 'ab',
  today,
  replacement: null,
  defaulted: null,
  protection: null,
}

const ending: Ending = {
  which: 'mo-1',
  numbered: 1,
  id: 'mo-1',
  circle: 'assembly',
  action: 'end',
  cite: 'mo-1/1',
  policy: 'po-1',
  of: 'assembly',
  ends: today,
  endedBy: 'mo-1/1',
  named: 'po-1',
  dated: '2026-10-24',
  today,
  stamp: '2026-10-24',
  protection: null,
}

const cited = near<Citing>({
  fitting: { which: 'mo-1', id: 'mo-1', closed: yesterday, circle: 'assembly', method: 'consent' },
  others: { closed: [null] },
  absent: { id: null, closed: null, circle: null, method: null },
})

const states: Record<string, (op: string) => object[]> = {
  'motion.closes': near<Closing>({
    fitting: { which: 'mo-1', id: 'mo-1', closed: today, deadline: yesterday, today },
    others: { closed: [null, yesterday], deadline: [today, tomorrow] },
    absent: { id: null, closed: null, deadline: null },
  }),
  'motion.authored': near<Authoring>({
    fitting: { which: 'mo-1', id: 'mo-1', author: 'assembly', named: 'assembly', circle: 'assembly', kind: 'circle', today },
    others: { author: ['treasurer', 'coordination'], named: [null, 'treasurer', 'coordination'], kind: ['role'] },
    absent: { id: null, author: null, circle: null, kind: null },
  }),
  'motion.proposes': near<Proposing>({
    fitting: { which: 'mo-1', id: 'mo-1', proposed: today, closed: null, deadline: tomorrow, actions: [{ n: 1 }], named: 1, today },
    others: { proposed: [yesterday], closed: [today], deadline: [today, yesterday], actions: [[], [{ n: 1 }, { n: 2 }]], named: [0, 2] },
    absent: { id: null, proposed: null, closed: null, deadline: null, actions: [] },
  }),
  'motion.balloted': near<Balloting>({
    fitting: { id: 'mo-1', ballot: 'open', named: 'open' },
    others: { ballot: ['secret'], named: [null, 'secret'] },
    absent: { id: null, ballot: null },
  }),
  'motion.decides_by': near<Deciding>({
    fitting: { procedure: 'consent', applies: yesterday, ends: null, today },
    others: { applies: [today, tomorrow], ends: [today, tomorrow] },
    absent: { applies: null, ends: null },
  }),
  'motion.sits': near<Citing>({ fitting: { which: 'mo-1', id: 'mo-1', closed: null, circle: 'assembly', method: 'consent' }, others: {}, absent: { id: null, circle: null, method: null } }),
  'motion.own_stance': near<Standing>({ fitting: { member: sofia, actor: sofia }, others: { member: [hugo, null], actor: [null, hugo] } }),
  'motion.on_roll': near<Rolled>({ fitting: { roll: sofia, motion: 'mo-1', circle: 'assembly', unseated: null }, others: { roll: [null] } }),
  'motion.seals': near<Sealing>({ fitting: { motion: 'mo-1', secret: false, committed: false }, others: { secret: [true], committed: [true] } }),
  'motion.posts': near<Posting>({
    fitting: { numbered: '7', message: 7, member: sofia, motion: 'mo-1', reply: 3, named: 'mo-1', replying: 3, actor: sofia },
    others: { member: [hugo], actor: [null, hugo], named: ['mo-2', null], reply: [null, 4], replying: [null, 4] },
    absent: { message: null, member: null, motion: null, reply: null },
  }),
  'motion.carried': cited,
  'motion.mandated': near<Mandating>({
    fitting: { which: 'mo-1', id: 'mo-1', circle: 'assembly', power: 'adopt-policy', op: 'motion:policy:adopt', about: 'assembly' },
    others: {},
    absent: { id: null, circle: null },
  }),
  'motion.adopts': near<Adopting>({
    fitting: adopting,
    others: {
      action: ['end', null],
      until: [today, tomorrow],
      policy: [null, 'po-2'],
      named: ['po-2', null],
      of: ['coordination'],
      kind: ['mandate'],
      motion: ['mo-2'],
      number: [2],
      hash: ['h2'],
      hex: ['cd'],
      committed: [null, 'cd'],
      adopted: [yesterday],
      applies: [tomorrow],
      ends: [tomorrow],
      replaces: ['po-0'],
      replacing: ['po-0'],
      protected: ['strict'],
      protects: ['strict'],
      takes: ['quorum'],
      defaults: ['quorum'],
    },
    absent: { id: null, circle: null, step: null, action: null, asked: null, worded: null, starts: null, until: null, protects: null, defaults: null, replacing: null, policy: null, of: null, kind: null, motion: null, number: null, hash: null, hex: null, adopted: null, applies: null, ends: null, replaces: null, protected: null, takes: null },
  }),
  'motion.ends': near<Ending>({
    fitting: ending,
    others: {
      action: ['policy', null],
      policy: [null, 'po-2'],
      named: ['po-2'],
      of: ['coordination'],
      ends: [null, yesterday],
      endedBy: [null, 'mo-2/1'],
      dated: [null, '2026-10-23'],
    },
    absent: { id: null, circle: null, action: null, cite: null, policy: null, of: null, ends: null, endedBy: null },
  }),
}

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of ruled) {
    assert.deepEqual(await disagreeing(db, rules, g as Guard<object>, states[g.fn]), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on one motion:
// proposed by sofia, with a message and a stance, closed, a policy of
// its actions adopted, then sofia's profile and books data erased.
const titleCommit = { $commit: 'a1'.repeat(32) }
const bodyCommit = { $commit: 'b2'.repeat(32) }
const messageCommit = { $commit: 'c3'.repeat(32) }
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'proposed',
      n: 1,
      actor: sofia,
      date: '2026-10-24',
      p: {
        motion: 'mo-1',
        procedure: 'consent',
        circle: 'assembly',
        ballot: 'open',
        deadline: '2026-11-01',
        title: titleCommit,
        body: bodyCommit,
        author: null,
        actions: [{ kind: 'policy', args: { kind: 'rule' } }],
      },
    },
  },
  { v: 1, event: { type: 'posted', n: 2, date: '2026-10-24', p: { motion: 'mo-1', message: 1, member: hugo, reply: null, body: messageCommit } } },
  { v: 1, event: { type: 'voted', n: 3, date: '2026-10-24', p: { motion: 'mo-1', receipt: 1, member: sofia, stance: 'for' } } },
  { v: 1, event: { type: 'closed', n: 4, date: '2026-10-25', p: { motion: 'mo-1', cutoff: 2 } } },
  { v: 1, event: { type: 'adopted', n: 5, p: { policy: 'po-1', motion: 'mo-1', n: 1 } } },
  { v: 1, event: { type: 'erased', n: 6, subject: sofia, classes: ['profile', 'books'] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]): Evolved => events.reduce((s, e) => evolve(s, e), empty())
  const state = replays({ versions, upcasters, fold }, log)
  assert.equal(state.motions.get('mo-1')?.closed, '2026-10-25')
  assert.equal(state.motions.get('mo-1')?.title.commitment, null)
  assert.equal(state.votes.get(1)?.stance.value, 'redacted')
})
