// Person's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through
// its upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { caseWhens, disagreeing, judging, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { day, replays, type Written } from '@cella/org-models'
import { evolve, rules, upcasters, versions, type Disclosing, type Enrolling, type Event, type Evolved, type Forgetting, type Profiling, type Revoking } from '../shared/models/index.ts'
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

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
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
    assert.equal(await forgets('["contact", "profile"]', '[]'), 'a person erases their contact details alone. Erase the class contact, and restrict nothing.')
    assert.equal(await forgets('["contact"]', '["contact"]'), 'a person erases their contact details alone. Erase the class contact, and restrict nothing.')
  } finally {
    await db.query('ROLLBACK')
  }
})

const [camille, hugo, scribe] = ['camille@lanterne.example', 'hugo@lanterne.example', 'scribe@lanterne.example']
const [laptop, phone, security] = ['aa'.repeat(32), 'bb'.repeat(32), `02${'cc'.repeat(32)}`]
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
  'person:person:disclose': {
    fitting: { person: camille, actor: camille } satisfies Disclosing,
    others: { person: [null, hugo], actor: [hugo, scribe] },
  },
  'person:person:forget': {
    fitting: { subject: camille, actor: camille } satisfies Forgetting,
    others: { subject: [null, hugo], actor: [hugo] },
  },
  'person:device:enrol': {
    fitting: { address: camille, named: phone.slice(0, 16), key: phone, holder: camille, enrolled: today, enrolledBy: laptop, actor: camille, device: laptop, today } satisfies Enrolling,
    others: { address: [null, hugo], holder: [hugo], enrolled: [yesterday], enrolledBy: [null, phone], device: [null, phone], actor: [hugo] },
    absent: { key: null, holder: null, enrolled: null, enrolledBy: null },
  },
  'person:device:revoke': {
    fitting: { named: phone.slice(0, 16), key: phone, holder: camille, revoked: today, actor: camille, today } satisfies Revoking,
    others: { holder: [hugo], revoked: [null, yesterday], actor: [hugo] },
    absent: { key: null, holder: null, revoked: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today: Camille entered
// by a feat's write with her first device, opting her own figures into
// open books' disclosure rule, her phone enrolled from her
// laptop, her email set, her phone revoked, and her contact details
// erased.
const name = { commitment: 'a'.repeat(64), n: 1 }
const email = { commitment: 'b'.repeat(64), n: 4 }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'entered', n: 1, person: { address: camille, name, email: null, phone: null }, values: [] } },
  { v: 1, event: { type: 'disclosed', n: 3, address: camille, discloses: true } },
  { v: 1, event: { type: 'enrolled', n: 1, device: { key: laptop, address: camille, label: name, enrolled: '2026-10-23', enrolled_by: null, revoked: null }, values: [] } },
  { v: 1, event: { type: 'enrolled', n: 2, device: { key: phone, address: camille, label: name, enrolled: '2026-10-23', enrolled_by: laptop, revoked: null }, values: [] } },
  { v: 2, event: { type: 'enrolled', n: 3, device: { key: security, alg: 'p256', address: camille, label: name, enrolled: '2026-10-23', enrolled_by: laptop, revoked: null }, values: [] } },
  { v: 1, event: { type: 'profiled', n: 4, address: camille, fields: { email }, values: [] } },
  { v: 1, event: { type: 'revoked', n: 5, key: phone, date: '2026-10-24' } },
  { v: 1, event: { type: 'erased', n: 6, subject: camille, classes: ['contact'] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce<Evolved>((s, e) => evolve(s, e), { people: new Map(), devices: new Map(), commitments: new Map() })
  const state = replays({ versions, upcasters, fold }, log)
  assert.deepEqual(state.people.get(camille), { address: camille, name, email: { commitment: null, n: 4 }, phone: null, discloses: true })
  assert.deepEqual([state.devices.get(laptop)?.revoked, state.devices.get(phone)?.revoked], [null, '2026-10-24'])
  // An enrolment at v1 named no algorithm: its device was Ed25519, which the
  // upcaster names; one at v2 names its own.
  assert.deepEqual([laptop, phone, security].map((k) => state.devices.get(k)?.alg), ['ed25519', 'ed25519', 'p256'])
})

// Only the person opts their own figures in or out of open books'
// disclosure rule: another person, and an agent acting for them under
// its own address, whatever mandate it holds, are refused in the rule's
// words, and the person themself stands.
test('a disclosure stands from the person it concerns alone, in its rule\'s words for anyone else', async () => {
  const words = 'a person opts their own figures in or out of open books\' disclosure rule alone. Sign in as the person whose figures they are: no mandate, motion or role opts in for them.'
  await db.query('BEGIN')
  try {
    assert.equal(await judging(db, 'person.own_disclosure', camille, { person: camille, discloses: true }), null)
    assert.equal(await judging(db, 'person.own_disclosure', camille, { person: camille, discloses: false }), null)
    assert.equal(await judging(db, 'person.own_disclosure', hugo, { person: camille, discloses: true }), words)
    assert.equal(await judging(db, 'person.own_disclosure', scribe, { person: camille, discloses: true }), words)
    assert.equal(await judging(db, 'person.own_disclosure', camille, { discloses: true }), words)
  } finally {
    await db.query('ROLLBACK')
  }
})

// Each op but a revocation registers whose record it concerns, read from
// its payload alone (`circle.whose`), so core's guard on its power judges
// it, a right or a mandate scoped holder covering only the actor's own;
// person's guards refuse no one on that ground but a disclosure's, the
// person's own consent, and an enrolment's, whose key it is being
// identity, not a power. A revocation names only its device.
test('each op registers whose record it concerns, and its guard leaves another person\'s to core\'s but a key\'s', async () => {
  const whose = async (op: string, payload: object) =>
    (await db.query<{ whose: string | null }>('SELECT circle.whose($1, $2) AS whose', [op, payload])).rows[0].whose
  const erasure = { erasure: { $erasure: { subject: camille, erased: ['contact'], restricted: [] } } }
  assert.equal(await whose('person:person:profile', { person: camille, fields: ['name'] }), camille)
  assert.equal(await whose('person:person:disclose', { person: camille, discloses: true }), camille)
  assert.equal(await whose('person:person:forget', { person: camille, ...erasure }), camille)
  assert.equal(await whose('person:device:enrol', { address: camille, key: phone }), camille)
  assert.equal(await whose('person:device:revoke', { key: phone, revoked: today }), null)
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Camille') ON CONFLICT DO NOTHING`, [camille])
    assert.equal(await judging(db, 'person.own_profile', hugo, { person: camille, fields: ['name'] }), null)
    assert.equal(await judging(db, 'person.forgets', hugo, erasure), null)
    assert.equal(await judging(db, 'person.enrols', hugo, { address: camille, key: phone }), 'a person enrols a device for their own address alone. Sign in as the person the device is for.')
  } finally {
    await db.query('ROLLBACK')
  }
})
