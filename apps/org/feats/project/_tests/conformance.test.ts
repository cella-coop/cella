// Project's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the
// same rule and in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`);
// and the readers its preview names, whom a mention may name, are those
// row-level security lets read each project (core db's `unread`).
// Run by `cella test conformance project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { replays, type Written } from '@cella/org-models'
import { base, disagreeing, seedOf, unheld, unlisted, unread, unsaid, vary, type Db, type Seat } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Budgeting, type Event, type Evolved, type Posting, type Reacting, type Resolving } from '../shared/models/index.ts'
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

test('every guard project registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'project'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one each command's guard lets stand.
const near = {
  'project:project:budget': {
    fitting: { named: 'website', id: 'website', budget: 1500000, amount: 1500000 } satisfies Budgeting,
    others: { named: [null, 'launch'], budget: [null, 900000], amount: [null, 900000] },
    absent: { id: null, budget: null },
  },
  'project:comment:post': {
    fitting: { asked: '12', comment: 12, author: sofia, project: 'website', parent: 7, text: 'Looks right.', above: null, named: 'website', answers: 7, wrote: 'Looks right.', actor: sofia } satisfies Posting,
    others: { asked: [null, '13'], above: [3], author: [hugo], actor: [null, hugo], project: ['launch'], parent: [null, 9], answers: [null], text: ['Looks wrong.'] },
    absent: { comment: null, author: null, project: null, parent: null, text: null, above: null },
  },
  'project:comment:resolve': {
    fitting: { asked: '7', comment: 7, parent: null } satisfies Resolving,
    others: { asked: [null, '8'], parent: [3] },
    absent: { comment: null, parent: null },
  },
  'project:comment:react': {
    fitting: { asked: '7', comment: 7, emoji: '🎉', circle: 'web', policy: null, turned: true } satisfies Reacting,
    others: { asked: [null, '8'], emoji: [null, '🔥', '👍'], circle: ['root'], policy: ['r-0003'], turned: [null, false] },
    absent: { comment: null, circle: null },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on a project
// created, given a milestone, completed, budgeted, iconed and archived.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'created', n: 1, project: 'relaunch', title: 'Website relaunch', circle: 'root', summary: 'Rebuild the public site', started: '2026-10-01', due: '2026-12-31' } },
  { v: 1, event: { type: 'added', n: 2, project: 'relaunch', milestone: 1, title: 'Design review', due: '2026-10-15' } },
  { v: 1, event: { type: 'completed', n: 3, project: 'relaunch', milestone: 1, day: '2026-10-16' } },
  { v: 1, event: { type: 'budgeted', n: 4, project: 'relaunch', amount: 1500000, currency: 'EUR' } },
  { v: 1, event: { type: 'iconed', n: 5, project: 'relaunch', icon: '🌐' } },
  { v: 1, event: { type: 'archived', n: 6, project: 'relaunch', day: '2026-12-31' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.project, evolve(m.get(e.project) ?? null, e, base)), new Map<string, Evolved>())
  const projects = replays({ versions, upcasters, fold }, log)
  const project = projects.get('relaunch')
  assert.equal(project?.archived, '2026-12-31')
  assert.equal(project?.milestones[0]?.completed, '2026-10-16')
})

test('the readers the preview names are those row-level security lets read each project', async () => {
  const make = async (d: Db, circle: string, id: string) => {
    await d.query(`INSERT INTO project.project (circle, id, title, started) VALUES ($1, $2, 'Read', '2026-10-20')`, [circle, id])
  }
  assert.deepEqual(await unread(db, { table: 'project.project', stage, make, readers }), [])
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
