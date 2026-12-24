// The reference index, on a seeded Lanterne: the founding's entry states
// the Refs of the records it carries in, read from its carried rows, so
// the rate card's embed of m-2026-011 shows in that motion's Linked from
// with no edit first; a write whose payload carries
// `refs` stores them in core's index as its entry is appended, one row
// per Ref, kept with the entry that stored it; a later entry restating a
// record's Refs in a role drops those it no longer lists and keeps the
// first entry of those it does; a Ref from an undeclared kind or role, to
// a kind no slice keeps, or of no `<kind>/<id>` shape is refused, and the
// write with it, as is one in a role another slice declared than the
// writing op's, and a kind or role declared again by another slice.
// The app reads the index only through `cella.linking`, and the web
// shell resolves each Ref as the reader: a record they read by its title
// and page, one they do not as Restricted, by its role's words alone.
// The declarations are the test's, in one transaction rolled back, so
// the scenario's log stays as the seed left it. Run by `cella test e2e
// refs`.
// covers: core

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import pg from 'pg'
import { sign } from './lanterne.ts'

// The shell's server reads the slices' client sides, whose components and
// the kit's icons no test renders: stubbed, as the reads scenario does.
const stub = `
const names = ['goto', 'refreshAll', 'invalidate', 'invalidateAll', 'applyAction', 'enhance', 'deserialize', 'page', 'navigating', 'updated']
export async function resolve(spec, ctx, next) {
  if (spec.endsWith('.svelte') || spec.endsWith('.css') || spec.startsWith('$app/') || spec.startsWith('phosphor-svelte/')) {
    return { url: 'data:text/javascript,' + encodeURIComponent('export default {};' + names.map((n) => 'export const ' + n + ' = () => {};').join('')), shortCircuit: true }
  }
  return next(spec, ctx)
}`
register(`data:text/javascript,${encodeURIComponent(stub)}`)
const { linking } = await import('#lib/server/calls.ts')

const su = new pg.Client()
const camille = 'camille@lanterne.example'
const nobody = 'nobody@lanterne.example'

const refused = (pattern: RegExp) => (e: Error & { code?: string }) => {
  assert.equal(e.code, '09000', e.message)
  assert.match(e.message, pattern)
  return true
}

// A write by hand, as a handler makes one, `import:run:record`, its
// payload carrying `refs` beside its run.
async function recording(refs: unknown, extra: Record<string, unknown> = {}) {
  const op = 'import:run:record'
  const request = { kind: 'members', name: 'by-hand.csv', dry: true, lines: 0 }
  const proof = await sign(camille)(op, request)
  await su.query(`SELECT set_config('cella.actor', $1, true)`, [camille])
  await su.query('SELECT cella.begin($1, $2, $3)', [op, camille, { request, ...proof }])
  const { rows } = await su.query<{ id: string; circle: string }>(
    `INSERT INTO import.run (kind, name, actor, day, dry, settled, refused, lines)
     VALUES ('members', 'by-hand.csv', $1, cella.verdict_date(), true, 0, 0, '[]') RETURNING id, circle`,
    [camille],
  )
  const payload = { run: rows[0].id, circle: rows[0].circle, kind: 'members', name: 'by-hand.csv', dry: true, settled: 0, refused: 0, lines: [], refs, ...extra }
  await su.query('SELECT cella.submit($1, $2, $3, $4)', [op, payload, camille, { request, ...proof }])
}

// The index's rows pointing at a record, as its owner reads them.
const pointing = async (kind: string, id: string) =>
  (await su.query<{ from: string; role: string; entry: string }>(`SELECT from_kind || '/' || from_id AS from, role, entry::text FROM cella.ref WHERE to_kind = $1 AND to_id = $2 ORDER BY 1`, [kind, id])).rows

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

test('the founding states the Refs of the records it carries in: the rate card embedding m-2026-011 shows in its Linked from, with no edit', async () => {
  assert.equal((await su.query<{ n: string }>('SELECT n::text FROM cella.head')).rows[0].n, '1', 'the log holds the founding alone')
  assert.deepEqual(await pointing('motions', 'm-2026-011'), [{ from: 'documents/rate-card-2027', role: 'embeds', entry: '1' }])
  const founding = (await su.query<{ refs: unknown }>(`SELECT form -> 'refs' AS refs FROM cella.log WHERE n = 1`)).rows[0].refs
  assert.deepEqual(
    (founding as { from: string; role: string; to: string[] }[]).find((r) => r.from === 'documents/rate-card-2027'),
    { from: 'documents/rate-card-2027', role: 'embeds', to: ['motions/m-2026-011'] },
    'the founding\'s own entry states them, read from its carried rows',
  )
  await su.query('BEGIN')
  try {
    await su.query('SET LOCAL ROLE cella_app')
    await su.query(`SELECT set_config('cella.actor', $1, true)`, [camille])
    assert.deepEqual(await linking(su, 'motions', 'm-2026-011'), [
      { label: 'Rate card 2027', sub: 'embeds it', href: '/documents/rate-card-2027', collection: 'documents' },
    ])
  } finally {
    await su.query('ROLLBACK')
  }
})

test('a write stores the Refs its payload carries, restated by record and role, resolved as the reader, and an undeclared one is refused', async () => {
  const task = (await su.query<{ id: string; title: string }>('SELECT id, title FROM task.task ORDER BY id LIMIT 1')).rows[0]
  const [p1, p2] = (await su.query<{ id: string }>('SELECT id FROM project.project ORDER BY id LIMIT 2')).rows.map((r) => r.id)
  assert.ok(task && p1 && p2, 'Lanterne holds a task and two projects')
  await su.query('BEGIN')
  try {
    await su.query(`SELECT cella.lets_refer('tasks', 'task'), cella.lets_refer('projects', 'project'), cella.lets_ref('tasks', 'about', 'is about it', 'import'), cella.lets_ref('tasks', 'against', 'is against it', 'task')`)

    // Undeclared, the write is refused whole, before any row is kept.
    await su.query('SAVEPOINT undeclared')
    await assert.rejects(recording([{ from: `tasks/${task.id}`, role: 'from', to: [`projects/${p1}`] }]), refused(/stores a Ref from tasks\/\S+ in the role from, which no slice declares for tasks; cella.lets_ref\('tasks', 'from'/))
    await su.query('ROLLBACK TO SAVEPOINT undeclared')

    // A role another slice declared: import's write may not store task's
    // Refs, and the write is refused whole, naming whose they are.
    await su.query('SAVEPOINT elsewhere')
    await assert.rejects(
      recording([{ from: `tasks/${task.id}`, role: 'against', to: [`projects/${p1}`] }]),
      refused(/of import:run:record, stores a Ref from tasks\/\S+ in the role against, which task declared; only the writes of task, or of a graft joining it, store it, or import declares a role of its own by cella.lets_ref\('tasks', <role>, <its words>, 'import'\)/),
    )
    await su.query('ROLLBACK TO SAVEPOINT elsewhere')

    // A kind or a role is declared once, by one slice: another's
    // declaration is refused, never taken over.
    for (const [sql, pattern] of [
      [`SELECT cella.lets_refer('tasks', 'project')`, /project declares the kind tasks, which task keeps/],
      [`SELECT cella.lets_ref('tasks', 'against', 'is against it', 'project')`, /project declares the role against of tasks, which task declared/],
    ] as const) {
      await su.query('SAVEPOINT declared')
      await assert.rejects(su.query(sql), refused(pattern))
      await su.query('ROLLBACK TO SAVEPOINT declared')
    }

    // A reading of carried Refs is a function (carried jsonb) RETURNS
    // jsonb, and one answering another kind's or role's Refs is refused.
    await su.query('SAVEPOINT reading')
    await assert.rejects(
      su.query(`SELECT cella.lets_ref('tasks', 'about', 'is about it', 'import', 'cella.ref_parts(bigint, jsonb)')`),
      refused(/import reads the carried Refs of tasks in the role about by cella.ref_parts\(bigint,jsonb\), which is no IMMUTABLE function \(carried jsonb\) RETURNS jsonb/),
    )
    await su.query('ROLLBACK TO SAVEPOINT reading')
    // The log's trigger runs a reading as its superuser owner, so one
    // that is not IMMUTABLE, a pure function of the payload, is refused.
    await su.query('SAVEPOINT volatile')
    await su.query(`CREATE FUNCTION task.volatile(carried jsonb) RETURNS jsonb LANGUAGE sql VOLATILE RETURN '[]'::jsonb`)
    await assert.rejects(
      su.query(`SELECT cella.lets_ref('tasks', 'against', 'is against it', 'task', 'task.volatile(jsonb)')`),
      refused(/task reads the carried Refs of tasks in the role against by task.volatile\(jsonb\), which is no IMMUTABLE function \(carried jsonb\) RETURNS jsonb/),
    )
    await su.query('ROLLBACK TO SAVEPOINT volatile')
    // Declared IMMUTABLE is not bound: a reading in another language, or
    // in sql with a string body, could run dynamic SQL, or call what
    // it names only at run time, so each is refused; only a BEGIN ATOMIC
    // body binds what it calls as it is created.
    for (const [name, body] of [
      ['dynamic', `LANGUAGE plpgsql IMMUTABLE AS $$ DECLARE got jsonb; BEGIN EXECUTE 'SELECT ''[]''::jsonb' INTO got; RETURN got; END $$`],
      ['quoted', `LANGUAGE sql IMMUTABLE AS $$ SELECT '[]'::jsonb $$`],
    ]) {
      await su.query('SAVEPOINT unbound')
      await su.query(`CREATE FUNCTION task.${name}(carried jsonb) RETURNS jsonb ${body}`)
      await assert.rejects(
        su.query(`SELECT cella.lets_ref('tasks', 'against', 'is against it', 'task', 'task.${name}(jsonb)')`),
        refused(new RegExp(`task reads the carried Refs of tasks in the role against by task\\.${name}\\(jsonb\\), which is no LANGUAGE sql function with a BEGIN ATOMIC body, bound as it is created`)),
      )
      await su.query('ROLLBACK TO SAVEPOINT unbound')
    }
    // A reading answering Refs of its own kind in another role is refused.
    await su.query('SAVEPOINT role')
    await su.query(`CREATE FUNCTION task.astray(carried jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE RETURN '[{"from": "tasks/t-1", "role": "about", "to": []}]'::jsonb`)
    await su.query(`SELECT cella.lets_ref('tasks', 'against', 'is against it', 'task', 'task.astray(jsonb)')`)
    await assert.rejects(
      su.query(`SELECT cella.carried_refs('{"tables": []}')`),
      refused(/task.astray\(jsonb\) reads the carried Refs of tasks in the role against as .*, which is no list of Refs from tasks in the role against/),
    )
    await su.query('ROLLBACK TO SAVEPOINT role')
    await su.query('SAVEPOINT stray')
    await su.query(`CREATE FUNCTION task.stray(carried jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE RETURN '[{"from": "projects/p-1", "role": "against", "to": []}]'::jsonb`)
    await su.query(`SELECT cella.lets_ref('tasks', 'against', 'is against it', 'task', 'task.stray(jsonb)')`)
    await assert.rejects(
      su.query(`SELECT cella.carried_refs('{"tables": []}')`),
      refused(/task.stray\(jsonb\) reads the carried Refs of tasks in the role against as .*, which is no list of Refs from tasks in the role against/),
    )
    await su.query('ROLLBACK TO SAVEPOINT stray')

    // Carrying rows is no founding's licence for any other entry: a
    // write that is not the log's first, `carried` in its payload, may
    // store no Ref in a role another slice declared, even the very Ref
    // its carried rows derive; nor may the log's first, past what its
    // carried rows hold as their slices read them. The log's first entry
    // is the seed's founding, so that case is driven through
    // `cella.restate_refs`, as the trigger calls it, with what it derived.
    const carried = { tables: [{ table: 'document.document', rows: [{ id: 'x', circle: 'assembly', title: 'X', embeds: ['motions/m-2026-011'] }] }], sequences: {} }
    const stated = [{ from: 'documents/x', role: 'embeds', to: ['motions/m-2026-011'] }]
    assert.deepEqual((await su.query(`SELECT cella.carried_refs($1) AS r`, [carried])).rows[0].r, stated, 'the carried row derives exactly the Ref stated')
    await su.query('SAVEPOINT carrying')
    await assert.rejects(
      recording(stated, { carried }),
      refused(/of import:run:record, stores a Ref from documents\/x in the role embeds, which document declared/),
    )
    await su.query('ROLLBACK TO SAVEPOINT carrying')
    await su.query('SAVEPOINT founding')
    await assert.rejects(
      su.query(`SELECT cella.restate_refs(1, 'import:run:record', $1, $2)`, [
        JSON.stringify([{ from: `tasks/${task.id}`, role: 'against', to: [`projects/${p1}`] }]),
        JSON.stringify([{ from: `tasks/${task.id}`, role: 'against', to: [`projects/${p2}`] }]),
      ]),
      refused(/stores a Ref from tasks\/\S+ in the role against, which task declared/),
    )
    await su.query('ROLLBACK TO SAVEPOINT founding')
    await su.query(`SELECT cella.restate_refs(1, 'import:run:record', $1, $1)`, [JSON.stringify([{ from: `tasks/${task.id}`, role: 'against', to: [`projects/${p1}`] }])])
    assert.deepEqual(await pointing('projects', p1), [{ from: `tasks/${task.id}`, role: 'against', entry: '1' }], 'the founding stores what its carried rows hold')
    await su.query(`SELECT cella.restate_refs(1, 'import:run:record', $1, $1)`, [JSON.stringify([{ from: `tasks/${task.id}`, role: 'against', to: [] }])])

    // The write reads as a write's until its transaction ends, so the
    // reader below reads after it is rolled back to here.
    await su.query('SAVEPOINT written')
    await recording([{ from: `tasks/${task.id}`, role: 'about', to: [`projects/${p1}`] }])
    const head = (await su.query<{ n: string }>('SELECT n::text FROM cella.head')).rows[0].n
    assert.deepEqual(await pointing('projects', p1), [{ from: `tasks/${task.id}`, role: 'about', entry: head }])

    // Restated, a Ref still listed keeps the entry that first stored it,
    // one added takes the restating entry's, and one no longer listed goes.
    const later = String(Number(head) + 1)
    await su.query(`SELECT cella.restate_refs($1, 'import:run:record', $2)`, [later, JSON.stringify([{ from: `tasks/${task.id}`, role: 'about', to: [`projects/${p1}`, `projects/${p2}`] }])])
    assert.deepEqual(await pointing('projects', p1), [{ from: `tasks/${task.id}`, role: 'about', entry: head }])
    assert.deepEqual(await pointing('projects', p2), [{ from: `tasks/${task.id}`, role: 'about', entry: later }])
    await su.query(`SELECT cella.restate_refs($1, 'import:run:record', $2)`, [later, JSON.stringify([{ from: `tasks/${task.id}`, role: 'about', to: [`projects/${p2}`] }])])
    assert.deepEqual(await pointing('projects', p1), [])

    // What else is refused, each naming what would allow it.
    for (const [refs, pattern] of [
      [[{ from: `tasks/${task.id}`, role: 'about', to: ['widgets/w-1'] }], /stores a Ref to widgets\/w-1, a kind no slice keeps; cella.lets_refer\('widgets', <owner>\)/],
      [[{ from: `tasks/${task.id}`, role: 'about', to: ['projects'] }], /stores the Ref projects, which names no kind or no id; a Ref is written <kind>\/<id>/],
      [[{ from: `tasks/${task.id}`, role: 'about', to: [7] }], /stores the Ref 7, which is no text/],
      [[{ from: `tasks/${task.id}`, to: [] }], /which name no role or no list to/],
      [{ from: `tasks/${task.id}` }, /carries refs that are no list/],
    ] as const) {
      await su.query('SAVEPOINT shape')
      await assert.rejects(su.query(`SELECT cella.restate_refs($1, 'import:run:record', $2)`, [later, JSON.stringify(refs)]), refused(pattern))
      await su.query('ROLLBACK TO SAVEPOINT shape')
    }

    // As the reader: the app reads the index only through `linking`, and
    // the shell resolves each Ref through its collection's read. The write
    // rolled back, the index holds the Ref to p2 the restating left.
    await su.query('ROLLBACK TO SAVEPOINT written')
    await su.query(`SELECT cella.restate_refs($1, 'import:run:record', $2)`, [later, JSON.stringify([{ from: `tasks/${task.id}`, role: 'about', to: [`projects/${p2}`] }])])
    await su.query('SET LOCAL ROLE cella_app')
    await su.query('SAVEPOINT raw')
    await assert.rejects(su.query('SELECT * FROM cella.ref'), (e: Error & { code?: string }) => e.code === '42501')
    await su.query('ROLLBACK TO SAVEPOINT raw')
    await su.query(`SELECT set_config('cella.actor', $1, true)`, [camille])
    assert.deepEqual(await linking(su, 'projects', p2), [{ label: task.title, sub: 'is about it', href: `/tasks/${encodeURIComponent(task.id)}`, collection: 'tasks' }])
    await su.query(`SELECT set_config('cella.actor', $1, true)`, [nobody])
    assert.deepEqual(await linking(su, 'projects', p2), [{ label: 'Restricted', sub: 'is about it' }])
    assert.deepEqual(await linking(su, 'projects', p1), [])
  } finally {
    await su.query('ROLLBACK')
  }
})
