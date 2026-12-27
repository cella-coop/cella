// The projects alone, on a database holding only the app's core and this
// feat: a project's id is a slug, it is owned by a circle that exists,
// the root where it names none, its milestones number in order and are
// in its circle, an archived project is frozen, and `project.budgets`
// checks the write set the budget it names; and its handlers write what
// evolve leaves, refusing a write over a project or a milestone not
// there and over an archived project before the append, and an append
// over a project archived since its load; and project keeps the
// projects kind, so a tenure is held for a project; and a body is saved
// only by whoever reads the project. Run by `cella test slice project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, base, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { actions, replay, type Archived, type Created, type Entry } from '../shared/models/index.ts'
import { addMilestone as add, archive, budget, completeMilestone as complete, create, icon } from '../server/handlers/project.ts'
import { postgres } from '../server/drivers/pg/projects.ts'
import type { OpenProjects } from '../server/ports/index.ts'

const db = new pg.Client()

const refused = async (sql: string, values: unknown[], says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(db.query(sql, values), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

const budgets = async (payload: object) =>
  (await db.query<{ r: string | null }>('SELECT project.budgets($1) AS r', [payload])).rows[0].r

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('brand', 'Brand')`)
  await db.query(
    `INSERT INTO project.project (id, title, circle, started, budget)
     VALUES ('ferrand-packaging', 'Maison Ferrand, packaging', 'brand', '2026-09-01', cella.amount(1400000))`,
  )
})

after(async () => {
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('contact', 'contact_project', 'membership_project', 'task')`)
  assert.deepEqual(rows, [])
})

test('a project\'s id is a slug', async () => {
  await db.query('BEGIN')
  await assert.rejects(
    db.query(`INSERT INTO project.project (id, title, started) VALUES ('Ferrand Packaging', 'x', '2026-09-01')`),
    /project_id_check/,
  )
  await db.query('ROLLBACK')
})

test('a project is owned by the circle it names, the root where it names none, and never by one that does not exist', async () => {
  await db.query('BEGIN')
  const { rows } = await db.query(`INSERT INTO project.project (id, title, started) VALUES ('studio-move', 'Moving the studio', '2026-09-01') RETURNING circle`)
  assert.deepEqual(rows, [{ circle: 'ag' }])
  await db.query('ROLLBACK')
  await assert.rejects(
    db.query(`INSERT INTO project.project (id, title, circle, started) VALUES ('typo', 'A typo', 'wbe', '2026-09-01')`),
    /project_circle_fkey/,
  )
  await assert.rejects(db.query(`INSERT INTO project.project (id, title, circle, started) VALUES ('none', 'None', NULL, '2026-09-01')`), /null value in column "circle"/)
})

test('project keeps the projects kind, so a tenure held for a project is taken', async () => {
  assert.deepEqual((await db.query(`SELECT owner FROM cella.ref_kind WHERE kind = 'projects'`)).rows, [{ owner: 'project' }])
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('steward', '*', 'Steward')`)
    const { rows } = await db.query(
      `INSERT INTO circle.tenure (holder, role, circle, held, since) VALUES ('ana@example.org', 'steward', 'brand', 'projects/ferrand-packaging', '2026-09-01') RETURNING held`,
    )
    assert.deepEqual(rows, [{ held: 'projects/ferrand-packaging' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('milestones number in the order they were added; the progress counts the complete ones and names the next', async () => {
  for (const [n, title, completed] of [
    [1, 'Range concept', '2026-09-11'],
    [2, 'Six packs, print-ready', '2026-09-25'],
    [3, 'Print supervision', null],
  ] as const) {
    await db.query('INSERT INTO project.milestone (project, n, title, completed) VALUES ($1, $2, $3, $4)', ['ferrand-packaging', n, title, completed])
  }
  const { rows } = await db.query('SELECT milestones, completed, next FROM project.progress WHERE id = $1', ['ferrand-packaging'])
  assert.deepEqual(rows[0], { milestones: 3, completed: 2, next: 'Print supervision' })
  // Each is in its project's circle, whatever its write named.
  const circles = await db.query(`SELECT DISTINCT circle FROM project.milestone WHERE project = 'ferrand-packaging'`)
  assert.deepEqual(circles.rows, [{ circle: 'brand' }])
})

test('project.budgets passes the budget the write set, and refuses one it did not, or no project', async () => {
  assert.equal(await budgets({ project: 'ferrand-packaging', amount: 1400000 }), null)
  assert.equal(await budgets({ project: 'ferrand-packaging', amount: 2000000 }), 'ferrand-packaging\'s budget was not set by this write. Set the budget the payload names.')
  assert.equal(await budgets({ project: 'nowhere', amount: 1 }), 'no project nowhere. Name a project the coop holds.')
})

test('an archived project is frozen: no budget, no milestone, no completion', async () => {
  await db.query(
    `INSERT INTO project.project (id, title, started, budget, archived)
     VALUES ('ondine-shop', 'Atelier Ondine, online shop', '2026-05-18', cella.amount(950000), '2026-09-01')`,
  )
  await refused(`UPDATE project.project SET budget = cella.amount(1) WHERE id = 'ondine-shop'`, [], /ondine-shop was archived on 2026-09-01/)
  await refused(
    `INSERT INTO project.milestone (project, n, title) VALUES ('ondine-shop', 1, 'More')`,
    [],
    /ondine-shop was archived on 2026-09-01: its milestones change no more/,
  )
})

// The handlers, each a write signed by a member who holds manage-project
// and set-budget in the root: a creation, a milestone, a completion, a
// budget, an icon and an archive write the project evolve leaves, which
// its entries replay to, row for row; a write over a project or a
// milestone not there, or over an archived project, is refused before the
// append, and an append over a project another write archived since its
// load is refused.
const scope = 'handlers.example'
const editor = 'editor@handlers.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: OpenProjects = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

// A command called with one item, answering its write's outcome.
const once = <I, T>(command: (items: I[], deps: Deps, open: OpenProjects) => Promise<Called<T>>, input: I, deps: Deps, open: OpenProjects) => single(command, open)(input, deps)

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The log's settled entries, in order, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

// A project and its milestones as evolve holds them, read from its rows.
const row = async (id: string) => {
  const { rows } = await db.query(
    `SELECT p.id, p.title, p.circle, p.summary, to_char(p.started, 'YYYY-MM-DD') AS started, to_char(p.due, 'YYYY-MM-DD') AS due,
       p.currency, cella.minor(p.budget)::float8 AS budget, to_char(p.archived, 'YYYY-MM-DD') AS archived, p.icon,
       coalesce((SELECT json_agg(json_build_object('circle', m.circle, 'project', m.project, 'n', m.n, 'title', m.title,
         'due', to_char(m.due, 'YYYY-MM-DD'), 'completed', to_char(m.completed, 'YYYY-MM-DD')) ORDER BY m.n)
       FROM project.milestone m WHERE m.project = p.id), '[]') AS milestones
     FROM project.project p WHERE p.id = $1`,
    [id],
  )
  return rows[0]
}

test('the handlers sign in as a member holding manage-project and set-budget in the root, which enables project', async () => {
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Editor')`, [editor])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(editor, 'laptop')).key, editor])
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-staff', $1, 'Staff')`, [root])
  for (const power of ['manage-project', 'set-budget']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-staff', $1, $2, $3, '2025-01-01')`, [root, power, `m-test/${power}`])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-staff')`, [root, editor])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'project')`, [root])
})

test('each handler writes the project evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Created>(await once(create, { title: 'Proof the catalogue', due: '2026-11-02' }, as(editor), open))
  assert.deepEqual(made, { project: 'proof-the-catalogue', circle: 'ag', started: '2026-10-24' })
  settledOf(await once(add, { project: made.project, title: 'First proofs' }, as(editor), open))
  assert.deepEqual(settledOf(await once(add, { project: made.project, title: 'Press check', due: '2026-11-01' }, as(editor), open)), {
    project: made.project,
    circle: 'ag',
    n: 2,
  })
  settledOf(await once(complete, { project: made.project, n: 1 }, as(editor), open))
  settledOf(await once(budget, { project: made.project, amount: 250000 }, as(editor), open))
  settledOf(await once(icon, { project: made.project, icon: 'book' }, as(editor), open))
  const done = settledOf<Archived>(await once(archive, { project: made.project }, as(editor), open))
  assert.deepEqual(done, { project: made.project, circle: 'ag', archived: '2026-10-24' })
  assert.deepEqual(replay(await logged(), base).get(made.project), await row(made.project))
})

test('a write over a project or a milestone not there, a circle named by anything but its id, or an archived project, is refused before the append', async () => {
  const { open, seen } = counted()
  const live = settledOf<Created>(await once(create, { title: 'Order paper' }, as(editor), open))
  seen.appends = 0
  assert.equal(reason(await once(complete, { project: live.project, n: 9 }, as(editor), open)), 'order-paper has no milestone 9')
  assert.equal(reason(await once(budget, { project: 'nowhere', amount: 1 }, as(editor), open)), 'no project nowhere. Name a project the coop holds.')
  assert.equal(reason(await once(create, { title: 'Hang the banner', circle: 'Brand' }, as(editor), open)), 'no circle Brand: a project names its circle by its id. Choose a circle the coop has, by its id.', 'a circle named by its name, not its id, is refused')
  assert.equal(reason(await once(add, { project: 'proof-the-catalogue', title: 'More' }, as(editor), open)), 'proof-the-catalogue was archived on 2026-10-24: its milestones change no more')
  assert.equal(reason(await once(budget, { project: 'proof-the-catalogue', amount: 1 }, as(editor), open)), 'proof-the-catalogue was archived on 2026-10-24')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  assert.equal(settledOf<Archived>(await once(archive, { project: 'proof-the-catalogue' }, as(editor), open)).archived, '2026-10-24', 'archiving again keeps the first day')
})

test('an append over a project another write archived since its load is refused', async () => {
  const made = settledOf<Created>(await once(create, { title: 'Collect the proofs' }, as(editor), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE project.project SET archived = '2026-10-20' WHERE id = $1`, [made.project]))
  assert.equal(reason(await once(budget, { project: made.project, amount: 5000 }, as(editor), open)), `${made.project} moved on since it was read`)
  assert.equal((await row(made.project)).archived, '2026-10-20', 'the other write stands')
})

// A call of several items is one entry, signed once (architecture/record-changes.md,
// "Plural calls"): a milestone's add stands alone, so each item that
// stands applies and each refused one is named by its place; a call of
// budgets is set whole or not.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)

test('a call of several milestones is one entry, applying each item that stands and naming each refused one by its place', async () => {
  const made = await create([{ title: 'Print the posters' }, { title: 'Hang the posters' }], as(editor), postgres)
  assert.equal(made.applied.length, 2, JSON.stringify(made.refused))
  const [a, b] = made.applied.map((m) => m.project)
  const before = await entries()
  const out = await add(
    [
      { project: a, title: 'Proofs' },
      { project: 'nowhere', title: 'Lost' },
      { project: a, title: 'Press check' },
      { project: b, title: 'Walls booked' },
    ],
    as(editor),
    postgres,
  )
  assert.deepEqual(
    out.applied.map((m) => [m.project, m.n]),
    [
      [a, 1],
      [a, 2],
      [b, 1],
    ],
    'an item\'s load sees the milestone the item before it added',
  )
  assert.deepEqual(out.refused, [{ item: 1, reason: 'no project nowhere', fix: null }])
  assert.equal(await entries(), before + 1, 'the call is one entry')
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 4, 'the entry holds every item in its place')
  const evolved = replay(await logged(), base)
  assert.deepEqual(evolved.get(a), await row(a), 'the call\'s entry replays to the rows')
  assert.deepEqual(evolved.get(b), await row(b))
})

test('a call of budgets one item of which is refused applies none and is no entry', async () => {
  const made = settledOf<Created>(await once(create, { title: 'Rent the hall' }, as(editor), postgres))
  const before = await entries()
  const out = await budget(
    [
      { project: made.project, amount: 90000 },
      { project: 'nowhere', amount: 1 },
    ],
    as(editor),
    postgres,
  )
  assert.deepEqual(out, {
    applied: [],
    refused: [
      { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' },
      { item: 1, reason: 'no project nowhere', fix: 'Name a project the coop holds.' },
    ],
    entry: null,
  })
  assert.equal(await entries(), before)
  assert.equal((await row(made.project)).budget, null, 'the budget the call would have set was rolled back with it')
})

test('each command declares whether a call is atomic, and none leaves it to its caller', () => {
  for (const op of ['project:project:create', 'project:milestone:add', 'project:milestone:complete', 'project:project:archive', 'project:project:icon', 'project:comment:post', 'project:comment:resolve', 'project:comment:react'] as const) {
    assert.equal(atomic(actions[op]), false, `${op} stands item by item`)
  }
  for (const op of ['project:project:budget', 'project:body:save'] as const) {
    assert.equal(atomic(actions[op]), true, `${op} is whole or not`)
  }
  assert.throws(() => atomic(actions['project:milestone:add'], true), /declares atomic false, not its caller's choice/)
})

test('a project\'s body is saved by whoever reads the project, never by one who discusses in its circle alone', async () => {
  const legible = async (actor: string, project: string) => {
    await db.query('BEGIN')
    try {
      await db.query(`SELECT set_config('cella.actor', $1, true), set_config('cella.writing', 'on', true)`, [actor])
      await db.query('SET LOCAL ROLE cella_guards')
      return (await db.query<{ r: string | null }>('SELECT project.legible($1) AS r', [{ project }])).rows[0].r
    } finally {
      await db.query('ROLLBACK')
    }
  }
  await db.query(`INSERT INTO project.project (id, title, started) VALUES ('read-before-saving', 'Read before saving', '2026-10-24')`)
  assert.equal(await legible(editor, 'read-before-saving'), null, 'manage-project in its circle reads it')
  assert.match((await legible('nobody@handlers.example', 'read-before-saving')) ?? '', /^a body's save is by someone who does not read this project of ag; a mandate there that reads it would allow it$/)
})
