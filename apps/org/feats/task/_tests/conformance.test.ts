// Task's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`); and the
// readers its preview names, whom a mention may name, are those
// row-level security lets read each task (core db's `unread`). Run by
// `cella test conformance task`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { caseWhens, disagreeing, judging, seedOf, unheld, unlisted, unread, unsaid, vary, type Db, type Seat } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, rules, upcasters, versions, type Event, type Evolved, type Posting, type Reacting, type Resolving } from '../shared/models/index.ts'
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

test('every guard task registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'task'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// A comment's mentions, in order, against those its payload names are
// arrays, which its guard compares as text[] by a sqlOnly rule: one list
// has many texts, `[ "hugo" ]` as `["hugo"]`. The post guard lets a
// comment whose mentions are its payload's stand, however written, and
// refuses one whose are not.
test('a comment\'s mentions, the guard compares as text[]', async () => {
  const mine = rules.filter((r) => r.on.includes('task:comment:post'))
  const at = mine.flatMap((r, i) => ('sqlOnly' in r ? [i] : []))
  const written = caseWhens(sql, 'task.posts') ?? []
  assert.deepEqual(at.map((i) => written[i]), [
    'ARRAY(SELECT m.person FROM task.mention m WHERE m.comment = c.id ORDER BY m.n) IS DISTINCT FROM ARRAY(SELECT jsonb_array_elements_text(coalesce(p.mentions, \'[]\')))',
  ])
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Sofia Marin'), ($2, 'Hugo Lefèvre'), ($3, 'Inès Haddad') ON CONFLICT DO NOTHING`, [sofia, hugo, ines])
    await db.query(`INSERT INTO task.task (id, title, created) VALUES ('tk-mentions', 'Mentions', '2026-10-24')`)
    await db.query(`INSERT INTO task.comment (id, task, author, text, posted) VALUES (90001, 'tk-mentions', $1, 'Over to @[hugo] and @[ines]', '2026-10-24')`, [sofia])
    await db.query(`INSERT INTO task.mention (comment, n, person) VALUES (90001, 1, $1), (90001, 2, $2)`, [hugo, ines])
    const posts = (mentions: string) =>
      judging(db, 'task.posts', sofia, `{"comment": "90001", "task": "tk-mentions", "text": "Over to @[hugo] and @[ines]", "mentions": ${mentions}}`)
    assert.equal(await posts(`[ "${hugo}" , "${ines}" ]`), null)
    assert.equal(await posts(`["${hugo}","${ines}"]`), null)
    assert.equal(await posts(`["${ines}", "${hugo}"]`), 'comment 90001 was posted otherwise than its payload names. Post it as the payload names it.')
    assert.equal(await posts(`["${hugo}"]`), 'comment 90001 was posted otherwise than its payload names. Post it as the payload names it.')
  } finally {
    await db.query('ROLLBACK')
  }
})

const [sofia, hugo, ines] = ['sofia@lanterne.example', 'hugo@lanterne.example', 'ines@lanterne.example']

// States near one each command's guard lets stand: a reply to a root,
// posted by its author as the payload names it; a root resolved; and a
// reaction turned on in a circle that allows them.
const near = {
  'task:comment:post': {
    fitting: {
      named: '7',
      id: 7,
      above: null,
      unknown: null,
      author: sofia,
      task: 'tk-0001',
      parent: 3,
      text: 'Ready for review, @[hugo]',
      namedTask: 'tk-0001',
      namedParent: 3,
      namedText: 'Ready for review, @[hugo]',
      actor: sofia,
    } satisfies Posting,
    others: {
      above: [1],
      named: [null, '8'],
      unknown: ['nobody@lanterne.example'],
      author: [hugo],
      actor: [null, hugo],
      namedTask: [null, 'tk-0002'],
      namedParent: [null, 4],
      namedText: ['Ready'],
    },
    absent: { id: null, above: null, author: null, task: null, parent: null, text: null },
  },
  'task:comment:resolve': {
    fitting: { named: '3', id: 3, parent: null } satisfies Resolving,
    others: { named: [null, '4'], parent: [1] },
    absent: { id: null, parent: null },
  },
  'task:comment:react': {
    fitting: { named: '7', id: 7, emoji: '👍', circle: 'web', reactions: 'on', policy: null, turned: true, reacted: true } satisfies Reacting,
    others: { named: [null, '8'], emoji: [null, '🦄'], circle: ['root'], reactions: [null, 'off'], policy: ['r-0003'], turned: [null, false], reacted: [false] },
    absent: { id: null, circle: null, reactions: null, reacted: false },
  },
} as const

const states = (op: string) => vary(near[op as keyof typeof near] as Parameters<typeof vary>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on two tasks:
// one created, moved, completed and changed, one created and erased.
const title = { $commit: 'a1'.repeat(32) }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'created', n: 1, task: 't-1', title, status: 'next', priority: 'normal', due: null, day: '2041-03-01' } },
  { v: 1, event: { type: 'created', n: 2, task: 't-2', title, status: 'backlog', priority: 'low', due: '2041-04-01', day: '2041-03-01' } },
  { v: 1, event: { type: 'moved', n: 3, task: 't-1', status: 'active' } },
  { v: 1, event: { type: 'completed', n: 4, task: 't-1', day: '2041-03-02' } },
  { v: 1, event: { type: 'changed', n: 5, task: 't-1', priority: 'urgent', due: null } },
  { v: 1, event: { type: 'erased', n: 6, task: 't-2' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.task, evolve(m.get(e.task) ?? null, e)), new Map<string, Evolved>())
  const tasks = replays({ versions, upcasters, fold }, log)
  assert.equal(tasks.get('t-1')?.status, 'done')
  assert.equal(tasks.get('t-2')?.title.commitment, null)
})

// A task in `circle`, as its migration makes one.
const make = async (d: Db, circle: string, id: string) => {
  await d.query(`INSERT INTO task.task (circle, id, title, created) VALUES ($1, $2, 'Read', '2026-10-20')`, [circle, id])
}

test('the readers the preview names are those row-level security lets read each task', async () => {
  assert.deepEqual(await unread(db, { table: 'task.task', stage, make, readers }), [])
})

// A preview naming whoever holds `discuss` a reader, a power that reads
// no task, names a reader row-level security refuses, and the suite says
// so.
test('a preview naming a reader row-level security refuses fails it', async () => {
  const wider = async (d: Db, id: string) => {
    const { rows } = await d.query<{ person: string }>(
      `SELECT p.address AS person FROM person.person p, task.task t
       WHERE t.id = $1 AND circle_person.may(p.address, 'discuss', NULL, t.circle, cella.verdict_date())`,
      [id],
    )
    return [...(await readers(d, id)), ...rows]
  }
  const problems = await unread(db, { table: 'task.task', stage, make, readers: wider })
  assert.ok(problems.length > 0)
  assert.ok(problems.every((p) => /the preview names a person holding discuss .* a reader, and row-level security shows them no such record$/.test(p)), problems.join('\n'))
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
