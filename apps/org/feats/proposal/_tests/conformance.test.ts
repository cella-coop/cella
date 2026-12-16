// Proposal's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite); and its lifecycle's
// SQL, the CHECK on its state and its trigger's moves, is written as the
// lifecycle's, and proposal.proposal, as installed, judges every pair
// of states as it does, and is named apart with its trigger dropped, a
// refusal added or its CHECK dropped; and a fixture log holding each of
// its domain events at every version replays through its upcaster chain
// into its evolve (core models' `replays`); and the readers its preview
// names, whom a mention may name, are those row-level security lets read
// each proposal (core db's `unread`). Run by `cella test
// conformance proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, lifecycleDisagreeing, lifecycleUnheld, seedOf, unheld, unlisted, unread, vary, type Db, type Seat, type Installed } from '@cella/org-db'
import { evolve, rules, status, upcasters, versions, type Commented, type Event, type Evolved, type Proposed } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'
import { readers } from '../server/drivers/pg/comment.ts'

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

// A proposal in a state, each date as the state holds it, so that no
// CHECK but its state's refuses it, and proposals in two states alike but
// in what a move sets: a withdrawn one was open first.
const installed: Installed = {
  table: 'proposal.proposal',
  key: 'id',
  row: (s) => ({
    id: 'p-lifecycle',
    title: 'Open on Saturdays',
    state: s,
    created: '2026-10-01',
    opened: s === 'draft' ? null : '2026-10-02',
    ended: s === 'adopted' || s === 'withdrawn' ? '2026-10-03' : null,
    motion: s === 'adopted' ? 'm-lifecycle' : null,
    adopted: s === 'adopted' ? 1 : null,
  }),
}

// What the installed proposal.proposal names apart from its lifecycle,
// with `change` made to it first, all of it rolled back after.
const judged = async (change?: string) => {
  await db.query('BEGIN')
  try {
    if (change) {
      await db.query(change)
    }
    return await lifecycleDisagreeing(db, status, installed)
  } finally {
    await db.query('ROLLBACK')
  }
}

test('its CHECK and its trigger\'s moves are written as its lifecycle\'s', () => {
  assert.deepEqual(lifecycleUnheld(sql, status), [])
})

test('proposal.proposal, as installed, judges every pair of states, and one undeclared, as its lifecycle does', async () => {
  assert.deepEqual(await judged(), [])
})

test('with its trigger dropped, proposal.proposal lets stand the moves its lifecycle refuses, and is named', async () => {
  const named = await judged('DROP TRIGGER moves ON proposal.proposal')
  for (const [o, n] of [['draft', 'adopted'], ['adopted', 'draft'], ['withdrawn', 'open'], ['open', 'open']]) {
    assert.ok(named.includes(`proposal.state: ${o} to ${n} is let stand, which the lifecycle's moves refuse`), named.join('\n'))
  }
})

test('with a refusal its lifecycle has not, proposal.proposal refuses a move its lifecycle lets, and is named', async () => {
  const named = await judged(`
    CREATE FUNCTION proposal.kept() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF OLD.state = 'draft' AND NEW.state = 'withdrawn' THEN RAISE EXCEPTION 'a draft is never withdrawn'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER kept BEFORE UPDATE ON proposal.proposal FOR EACH ROW EXECUTE FUNCTION proposal.kept();`)
  assert.deepEqual(named, [`proposal.state: draft to withdrawn is refused, which the lifecycle's moves let: a draft is never withdrawn`])
})

test('with its CHECK on the state dropped, proposal.proposal lets an undeclared state stand, and is named', async () => {
  const named = await judged(`ALTER TABLE proposal.proposal DROP CONSTRAINT proposal_state_check`)
  assert.equal(named[0], 'proposal.state: 0 CHECKs over the status alone, not one')
  assert.ok(named.includes('proposal.state: a row undeclared is let stand, which the lifecycle does not declare'), named.join('\n'))
})

// Each domain event at every version, v1 for each today, on two
// proposals: one drafted, published and adopted by a motion, then
// erased, one drafted and withdrawn.
const draftedTitle = { $commit: 'a1'.repeat(32) }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'drafted', n: 1, proposal: 'p-1', circle: 'assembly', title: draftedTitle, joint: null, day: '2026-10-01' } },
  { v: 1, event: { type: 'published', n: 2, proposal: 'p-1', day: '2026-10-02' } },
  { v: 1, event: { type: 'adopted', n: 3, proposal: 'p-1', day: '2026-10-10', motion: 'mo-1', revision: 1 } },
  { v: 1, event: { type: 'erased', n: 4, proposal: 'p-1' } },
  { v: 1, event: { type: 'drafted', n: 5, proposal: 'p-2', circle: 'assembly', title: draftedTitle, joint: null, day: '2026-10-01' } },
  { v: 1, event: { type: 'withdrawn', n: 6, proposal: 'p-2', day: '2026-10-05' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.proposal, evolve(m.get(e.proposal) ?? null, e)), new Map<string, Evolved>())
  const proposals = replays({ versions, upcasters, fold }, log)
  assert.equal(proposals.get('p-1')?.state, 'adopted')
  assert.equal(proposals.get('p-1')?.title.commitment, null)
  assert.equal(proposals.get('p-2')?.state, 'withdrawn')
})

test('the readers the preview names are those row-level security lets read each proposal', async () => {
  const make = async (d: Db, circle: string, id: string) => {
    await d.query(`INSERT INTO proposal.proposal (circle, id, title, created) VALUES ($1, $2, 'Read', '2026-10-20')`, [circle, id])
  }
  assert.deepEqual(await unread(db, { table: 'proposal.proposal', stage, make, readers }), [])
})

// The readers' states written as core's tables hold circles, people and
// their seats, which a core library writes not (core db's `unread`).
const stage = async (d: Db, { circles, seats }: { circles: readonly string[]; seats: readonly Seat[] }) => {
  const s = JSON.stringify(seats)
  await d.query(`INSERT INTO circle.circle (id, name) SELECT c, c FROM unnest($1::text[]) c`, [circles])
  await d.query(`INSERT INTO person.person (address, name) SELECT person, name FROM jsonb_to_recordset($1) AS s(person text, name text)`, [s])
  await d.query(`INSERT INTO circle.role (id, circle, name) SELECT role, circle, role FROM jsonb_to_recordset($1) AS s(role text, circle text) WHERE circle IS NOT NULL`, [s])
  await d.query(`INSERT INTO circle.tenure (circle, holder, role) SELECT circle, person, role FROM jsonb_to_recordset($1) AS s(circle text, person text, role text) WHERE circle IS NOT NULL`, [s])
  await d.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope)
     SELECT role, circle.assembly(), power, policy, '2026-01-01', scope FROM jsonb_to_recordset($1) AS s(role text, power text, policy text, scope text) WHERE power IS NOT NULL`,
    [s],
  )
}
