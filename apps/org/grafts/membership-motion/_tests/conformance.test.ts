// Membership-motion's conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, but those SQL alone
// writes; and over generated states, the compiled SQL, run by Postgres,
// refuses and allows as `decide` does in TypeScript, by the same rule
// and in the same words, each THEN its rule's words compiled (core db's
// suite); and a fixture log holding each of its domain events
// at every version replays through its upcaster chain into its evolve
// (core models' `replays`). Run by `cella test conformance
// membership-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import {
  evolve,
  rules,
  upcasters,
  versions,
  type Event,
  type Replaced,
  type Admitting,
  type CircleAmending,
  type CircleCreating,
  type Closing,
  type Ending,
  type FeatureEnabling,
  type GroupShowing,
  type Installing,
  type ItemHiding,
  type LayoutArranging,
  type RoleAmending,
  type RoleMaking,
  type RoleSeating,
  type RoleUnseating,
  type Scoping,
  type SeatAdding,
  type SeatEnding,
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

test('every guard membership-motion registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'membership-motion'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [ines, hugo] = ['ines@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const yesterday = day('2026-10-23')

// States near one each command's guard lets stand; a motion that has not
// carried lets every one stand.
type Near<S extends object> = Parameters<typeof vary<S>>[0]

const ending: Near<Ending> = {
  fitting: { uncarried: false, motion: 'mo-0001', which: 'mo-0001', verb: 'suspend' },
  others: { uncarried: [true], motion: [null] },
}

const seatAdding: Near<SeatAdding> = {
  fitting: {
    uncarried: false, motion: 'mo-0001', which: 'mo-0001', numbered: 12, seat: 12, since: today, until: null, today, circle: 'works', place: 'works as treasurer', unseated: null,
  },
  others: { uncarried: [true], motion: [null], seat: [null], since: [yesterday, null], until: [today] },
  absent: { seat: null, since: null, until: null, circle: null, place: null },
}

const seatEnding: Near<SeatEnding> = {
  fitting: { uncarried: false, motion: 'mo-0001', which: 'mo-0001', numbered: 12, seat: 12, until: today, today, within: 'works', circle: 'works' },
  others: { uncarried: [true], motion: [null], seat: [null], until: [null, yesterday] },
  absent: { seat: null, until: null, circle: null },
}

const roleSeating: Near<RoleSeating> = {
  fitting: {
    uncarried: false, motion: 'mo-0001', which: 'mo-0001', numbered: 12, seat: 12, role: 'treasurer', since: today, until: null, today, circle: 'works', flaw: null,
  },
  others: { uncarried: [true], motion: [null], seat: [null], role: [null], since: [yesterday, null], until: [today] },
  absent: { seat: null, role: null, since: null, until: null, circle: null },
}

const roleUnseating: Near<RoleUnseating> = {
  fitting: { uncarried: false, motion: 'mo-0001', which: 'mo-0001', seat: 12, role: 'treasurer', until: today, today, named: 'treasurer', within: 'works', circle: 'works' },
  others: { uncarried: [true], motion: [null], seat: [null], role: [null], until: [null, yesterday] },
  absent: { seat: null, role: null, until: null, circle: null },
}

const circleCreating: Near<CircleCreating> = {
  fitting: { uncarried: false, motion: 'mo-0001', which: 'mo-0001', named: 'works', circle: 'works', name: 'Works', assembly: false, today },
  others: { uncarried: [true], motion: [null], circle: [null], assembly: [true] },
  absent: { circle: null, name: null, assembly: null },
}

const circleAmending: Near<CircleAmending> = {
  fitting: { motion: 'mo-0001', which: 'mo-0001', named: 'works', circle: 'works', terms: '{"name": "Works"}', flaw: null },
  others: { motion: [null], circle: [null] },
}

const admitting: Near<Admitting> = { fitting: { motion: 'mo-0001', which: 'mo-0001', shares: 3 }, others: { motion: [null] } }

const arranging = { motion: 'mo-0001', which: 'mo-0001', subject: 'assembly', flaw: null }
const layoutArranging: Near<LayoutArranging> = { fitting: { ...arranging, features: 'Work: task.tasks' }, others: { motion: [null] } }
const groupShowing: Near<GroupShowing> = { fitting: { ...arranging, group: 'work' }, others: { motion: [null] } }
const itemHiding: Near<ItemHiding> = { fitting: { ...arranging, item: 'task.tasks' }, others: { motion: [null] } }
const featureEnabling: Near<FeatureEnabling> = { fitting: { ...arranging, feature: 'task' }, others: { motion: [null] } }
const installing: Near<Installing> = { fitting: { motion: 'mo-0001', which: 'mo-0001', names: 'task', flaw: null }, others: { motion: [null] } }

const roleMaking: Near<RoleMaking> = {
  fitting: { uncarried: false, motion: 'mo-0001', which: 'mo-0001', named: 'treasurer', role: 'treasurer', circle: 'works', name: 'Treasurer', flaw: null },
  others: { uncarried: [true], motion: [null], role: [null] },
}

const roleAmending: Near<RoleAmending> = {
  fitting: { uncarried: false, motion: 'mo-0001', which: 'mo-0001', named: 'treasurer', role: 'treasurer', terms: '{"holders": 2}', flaw: null },
  others: { uncarried: [true], motion: [null], role: [null] },
}

const closing: Near<Closing> = {
  fitting: { uncarried: false, seat: 12, seated: ines, member: ines, which: 'mo-0001', flaw: null },
  others: { uncarried: [true], seat: [null], seated: [hugo], member: [null, hugo] },
  absent: { seat: null, seated: null },
}

const scoping: Near<Scoping> = {
  fitting: {
    entries: 0,
    roots: 1,
    chosen: 'scop',
    form: 'scop',
    started: null,
    named: 'mo-0001',
    motion: 'mo-0001',
    circle: 'assembly',
    closed: yesterday,
    decided: 'consent',
    root: 'assembly',
    procedure: 'consent',
    stray: null,
    founders: 3,
    unseated: 0,
    undecided: 0,
  },
  others: { entries: [1, 5], roots: [0, 2], form: [null], started: ['scop', 'cta'], named: [null], motion: [null], circle: ['works'], closed: [null] },
}

const near: Record<string, Near<object>> = {
  'membership:member:suspend': ending,
  'membership:member:reinstate': ending,
  'membership:member:exclude': ending,
  'circle:seat:add': seatAdding,
  'circle:seat:remove': seatEnding,
  'circle:role:seat': roleSeating,
  'circle:role:unseat': roleUnseating,
  'circle:circle:create': circleCreating,
  'circle:circle:amend': circleAmending,
  'circle:circle:arrange': layoutArranging,
  'circle:circle:show': groupShowing,
  'circle:circle:hide-item': itemHiding,
  'circle:circle:enable': featureEnabling,
  'circle:circle:install': installing,
  'circle:circle:retire': installing,
  'circle:role:make': roleMaking,
  'circle:role:amend': roleAmending,
  'membership:member:admit': closing,
  'membership-motion:scope:found': scoping,
}

// `admits` judges an admission by the cited motion and its shares alone.
const states = (fn: string) => (op: string) => vary(fn === 'membership_motion.admits' ? admitting : near[op], 400, seedOf(op))
test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing<object>(db, rules, g, states(g.fn)), [], g.fn)
  }
})

// Membership-motion's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it; a second change of
// the motion's to the same circle keeps no row.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'replaced', n: 1, motion: 'm-1', op: 'circle:circle:amend', subject: 'ops', what: '', was: { name: 'Ops' } } },
  { v: 1, event: { type: 'replaced', n: 1, motion: 'm-1', op: 'circle:circle:enable', subject: 'ops', what: 'task', was: false } },
  { v: 1, event: { type: 'replaced', n: 2, motion: 'm-1', op: 'circle:circle:amend', subject: 'ops', what: '', was: { name: 'Operations' } } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Replaced>())
  const replaced = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...replaced.values()], [
    { motion: 'm-1', op: 'circle:circle:amend', subject: 'ops', what: '', was: { name: 'Ops' } },
    { motion: 'm-1', op: 'circle:circle:enable', subject: 'ops', what: 'task', was: false },
  ])
})
