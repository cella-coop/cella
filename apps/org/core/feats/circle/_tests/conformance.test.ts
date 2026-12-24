// Circle's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's
// words; and over generated states, the compiled SQL, run by Postgres,
// refuses and allows as `decide` does in TypeScript, by the same rule and
// in the same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { decide, replays, said, type Written } from '@cella/org-models'
import { evolve, none, rules, upcasters, versions, type Enabling, type Event, type Hiding, type Installing, type Retiring, type Showing, type Viewing } from '../shared/models/index.ts'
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

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// States near one each command's guard lets stand: a row set as the
// payload says, from what it was, the names its words say among them.
const types = { boolean: ['string', null], was: ['number', null] }
const showing = {
  fitting: { circle: 'finance', group: 'books', flaw: null, shownType: 'boolean', wasType: 'boolean', shown: true, was: false, held: true } satisfies Showing,
  others: { shownType: types.boolean, wasType: types.was, shown: [false], was: [true], held: [false] },
}
const hiding = {
  fitting: { circle: 'finance', item: 'bill.bills', flaw: null, hiddenType: 'boolean', wasType: 'boolean', hidden: true, was: false, held: true } satisfies Hiding,
  others: { hiddenType: types.boolean, wasType: types.was, hidden: [false], was: [true], held: [false] },
}
const enabling = {
  fitting: { circle: 'finance', feature: 'bill', flaw: null, enabledType: 'boolean', wasType: 'boolean', enabled: true, was: false, held: true } satisfies Enabling,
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
    fitting: { circle: 'finance', named: 'finance', specType: 'object', publishedType: 'boolean' } satisfies Viewing,
    others: { specType: ['array', null], publishedType: ['string', null] },
    absent: { circle: null },
  },
  'circle:circle:install': {
    fitting: { names: 'bill', flaw: null, featsType: 'array', wasType: 'array' } satisfies Installing,
    others: { featsType: ['string', null], wasType: ['object', null] },
  },
  'circle:circle:retire': {
    fitting: { names: 'bill', flaw: null, featsType: 'array', graftsType: 'array', wasType: 'array' } satisfies Retiring,
    others: { featsType: ['string', null], graftsType: ['object', null], wasType: ['object', null] },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// A row's write that changes nothing says the row as it stands, true or
// false: the words agreeing is not enough, they must be true of the value
// read.
test('a row\'s write that changes nothing says the value it would leave, true or false', () => {
  const unchanged = [
    { op: 'circle:circle:show', state: showing.fitting, field: 'shown', yes: 'the circle finance shows the group books so already', no: 'the circle finance does not show the group books so already' },
    { op: 'circle:circle:hide-item', state: hiding.fitting, field: 'hidden', yes: 'the circle finance hides the menu item bill.bills so already', no: 'the circle finance does not hide the menu item bill.bills so already' },
    { op: 'circle:circle:enable', state: enabling.fitting, field: 'enabled', yes: 'the circle finance enables the feature bill so already', no: 'the circle finance does not enable the feature bill so already' },
  ]
  for (const { op, state, field, yes, no } of unchanged) {
    for (const [value, words] of [[true, yes], [false, no]] as const) {
      const s = { ...state, [field]: value, was: value, held: value }
      const refused = decide(rules, op, s)
      assert.ok(refused, `${op} with ${field} and was both ${value} is refused`)
      assert.equal(said(refused, s).split('. ')[0], words, `${op} with ${field} and was both ${value}`)
    }
  }
})

// Each domain event at every version, v1 for each today: the root
// founded with a founder seated in it; a circle made,
// amended and its layout arranged; a role made in it and amended; a
// person seated in the role and unseated, and another in it for a
// project; the role seated as a
// member of the circle and unseated; a group shown in it, an item hidden
// and a feature enabled, its icon set and a view saved to it; and a feat
// installed and retired.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'rooted', n: 1, circle: 'ag', name: 'Assembly', purpose: 'every member, one vote', procedure: 'consent', seats: [{ seat: 9, member: 'sofia@lanterne.example' }], day: '2041-02-01' } },
  { v: 1, event: { type: 'created', n: 1, circle: 'ops', name: 'Ops', purpose: 'Runs the place' } },
  { v: 1, event: { type: 'amended', n: 2, circle: 'ops', was: { name: 'Ops' }, name: 'Operations', purpose: null, procedure: null } },
  { v: 1, event: { type: 'arranged', n: 3, circle: 'ops', was: '', features: 'Books: circle.circles', groups: ['books'], installed: ['circle.circles'] } },
  { v: 1, event: { type: 'made', n: 4, role: 'steward', circle: 'ops', name: 'Steward', duty: 'Keeps the keys', holders: 2 } },
  { v: 1, event: { type: 'remade', n: 5, role: 'steward', was: { holders: 2 }, name: null, duty: null, holders: null } },
  { v: 1, event: { type: 'seated', n: 6, seat: 1, circle: 'ops', member: 'sofia@lanterne.example', role: 'steward', day: '2041-02-03' } },
  { v: 1, event: { type: 'unseated', n: 7, seat: 1, role: 'steward', day: '2041-02-04' } },
  { v: 1, event: { type: 'tenured', n: 7, seat: 3, circle: 'ops', member: 'ines@lanterne.example', role: 'steward', record: 'wards/w-1', day: '2041-02-04' } },
  { v: 1, event: { type: 'joined', n: 8, seat: 2, circle: 'ops', role: 'steward', day: '2041-02-04' } },
  { v: 1, event: { type: 'left', n: 9, seat: 2, day: '2041-02-05' } },
  { v: 1, event: { type: 'shown', n: 10, circle: 'ops', group: 'books', shown: true, was: false } },
  { v: 1, event: { type: 'hidden', n: 11, circle: 'ops', item: 'circle.circles', hidden: true, was: false } },
  { v: 1, event: { type: 'enabled', n: 12, circle: 'ops', feature: 'bill', enabled: true, was: false } },
  { v: 1, event: { type: 'iconed', n: 13, circle: 'ops', icon: 'rocket' } },
  { v: 1, event: { type: 'viewed', n: 14, view: 'v-1', circle: 'ops', collection: 'tasks', name: 'Board', spec: { layout: 'board' }, published: false } },
  { v: 1, event: { type: 'installed', n: 15, feats: ['bill'], was: [] } },
  { v: 1, event: { type: 'retired', n: 16, feats: ['bill'], was: ['bill'], day: '2041-02-06' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const state = replays({ versions, upcasters, fold: (events: readonly Event[]) => events.reduce(evolve, none()) }, log)
  assert.equal(state.circles.get('ag')?.assembly, true)
  assert.equal(state.members.get(9)?.person, 'sofia@lanterne.example')
  assert.equal(state.circles.get('ops')?.name, 'Operations')
  assert.equal(state.roles.get('steward')?.holders, null)
  assert.equal(state.tenures.get(1)?.until, '2041-02-04')
  assert.equal(state.tenures.get(3)?.held, 'wards/w-1')
  assert.equal(state.members.get(2)?.until, '2041-02-05')
  assert.equal(state.features.get('circle.circles')?.group, 'books')
  assert.deepEqual([state.shown.size, state.hidden.size, state.enabled.size], [1, 1, 1])
  assert.equal(state.circles.get('ops')?.icon, 'rocket')
  assert.equal(state.views.get('v-1')?.name, 'Board')
  assert.equal(state.installs.get('bill')?.retired, '2041-02-06')
})
