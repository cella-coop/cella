// The denial scenario, generated for every slice: on a seeded Lanterne,
// a person signed in who holds no mandate and is no member reads every
// table, view and row-returning definer function each feat and graft
// makes, and core's structure, and sees no row but those its slice declares
// shared and its registries; a member of the scope reads the structure
// whole. No slice opts in: the slices are read from the tree and
// their objects from the database, and a slice whose schema the database
// lacks, or a schema no slice owns, fails. What Lanterne leaves empty
// denies nothing, and is named unproven. An entry that commits to no one
// opens to its writer and its power's holders alone, never to a person
// signed in who reads none of its records, and a holder reads it only
// where their mandate covers the owning circle of the record its write
// concerns, even where the write names no circle. Under `cella test e2e
// --since` it reads only the slices the diff reaches, and neither core's
// structure nor the tree whole (`walk.ts`). Run by `cella test e2e
// denial`.
// walks: slices
// tier: smoke

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { schedule } from '@cella/org-meeting/api'
import { postComment } from '@cella/org-task/api'
import { single } from '@cella/org-db'
import { table } from '@cella/org-graft-meeting-motion/api'
import { reader as lanterne, sign } from './lanterne.ts'
import * as walk from './walk.ts'

// Task's comment, posted as a call of one, answering its write's outcome.
const post = single(postComment)

const root = join(import.meta.dirname, '../../../..')

// Every slice that makes SQL, by its schema, with its SQL's directory, its
// pg driver, `server/drivers/pg/`, where it holds a `.sql` file: a feat's
// and a graft's, at every node of the tree, and a core graft's,
// `core/grafts/<graft>/server/drivers/pg/`.
function slices(): Map<string, { name: string; sql: string }> {
  const out = new Map<string, { name: string; sql: string }>()
  const node = (dir: string) => {
    for (const kind of ['feats', 'grafts', 'core/grafts']) {
      const under = join(dir, kind)
      if (!existsSync(under)) continue
      for (const name of readdirSync(under).sort()) {
        const sql = join(under, name, 'server/drivers/pg')
        if (existsSync(sql) && readdirSync(sql).some((f) => f.endsWith('.sql'))) out.set(name.replaceAll('-', '_'), { name, sql })
        if (kind === 'feats') node(join(under, name))
      }
    }
  }
  node(root)
  return out
}

// A retired slice's migrations drop the schema they made, and leave it
// nothing to read.
const retired = (schema: string, sql: string) =>
  readdirSync(sql).some((f) => f.endsWith('.sql') && new RegExp(`DROP SCHEMA ${schema};`).test(readFileSync(join(sql, f), 'utf8')))

// The schemas no feat or graft owns: the notary's and the migrations',
// layers under every slice, and core's. The analytics port's is read as a
// slice's is, and so are core's circles and its register of policies, the
// coop's structure, which a member of the scope reads whole
// ([circle](../../../feats/circle/index.md#who-reads-the-structure)),
// core's people, read by their owning circle as a slice's records are, and
// core's blobs and fields, which the app reads only behind a record's own
// read.
const LAYERS = new Set(['cella', 'vault', 'migration', 'public'])
const STRUCTURE = ['circle', 'policy']
const PEOPLE = 'person'
const BLOBS = 'blob'
const FIELDS = 'field'
const PORT = 'analytics'

const nobody = 'nobody@denial.example'
const su = new pg.Client()
let reader: pg.Client

// Everything a schema holds that a reader may read rows of: its tables,
// shared where a policy that lets the app's role read is a registry or
// commented `shared: why`; its views, shared where their comment declares
// it, and reading as their reader or as their owner; and its definer
// functions that return rows, declared shared or keyed by their comment.
const OBJECTS = `
  SELECT 'table' AS kind, c.oid::regclass::text AS name, NULL AS comment,
         EXISTS (SELECT FROM pg_policy p
                 WHERE p.polrelid = c.oid AND p.polpermissive AND p.polcmd IN ('r', '*')
                   AND (p.polroles = '{0}' OR 'cella_app'::regrole = ANY (p.polroles))
                   AND (p.polname = 'registry' OR obj_description(p.oid, 'pg_policy') ~ '^shared: \\S')) AS shared,
         false AS invoker,
         has_table_privilege('cella_app', c.oid, 'SELECT') AS granted
  FROM pg_class c WHERE c.relnamespace = $1::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relispartition
  UNION ALL
  SELECT 'view', c.oid::regclass::text, obj_description(c.oid, 'pg_class'),
         coalesce(obj_description(c.oid, 'pg_class') ~ '^audience: shared', false),
         coalesce(c.reloptions && '{security_invoker=true,security_invoker=on}', false),
         has_table_privilege('cella_app', c.oid, 'SELECT')
  FROM pg_class c WHERE c.relnamespace = $1::regnamespace AND c.relkind IN ('v', 'm')
  UNION ALL
  SELECT 'function', p.oid::regprocedure::text, obj_description(p.oid, 'pg_proc'),
         coalesce(obj_description(p.oid, 'pg_proc') ~ '^audience: shared', false),
         false,
         has_function_privilege('cella_app', p.oid, 'EXECUTE')
  FROM pg_proc p WHERE p.pronamespace = $1::regnamespace AND p.prokind = 'f' AND p.prosecdef
    AND (p.proretset OR p.prorettype = 'record'::regtype OR p.prorettype IN (SELECT oid FROM pg_type WHERE typtype = 'c'))
  ORDER BY 1, 2`

type Read = { kind: 'table' | 'view' | 'function'; name: string; comment: string | null; shared: boolean; invoker: boolean; granted: boolean }

// What each view reads, a relation or a function, by name.
const READS = `
  SELECT DISTINCT r.ev_class::regclass::text AS view,
         CASE d.refclassid WHEN 'pg_class'::regclass THEN d.refobjid::regclass::text ELSE d.refobjid::regprocedure::text END AS reads
  FROM pg_rewrite r JOIN pg_depend d ON d.classid = 'pg_rewrite'::regclass AND d.objid = r.oid
  WHERE d.refclassid IN ('pg_class'::regclass, 'pg_proc'::regclass) AND d.refobjid <> r.ev_class`

// What `actor`, `nobody` unless named, reads of a table or a view, or of a
// function keyed by a secret they cannot hold, in a transaction rolled
// back; null where the app's role may not read it at all.
async function as(read: Read, actor = nobody): Promise<number | null> {
  await reader.query('BEGIN')
  try {
    await reader.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    if (read.kind !== 'function') return (await reader.query(`SELECT count(*)::int AS n FROM ${read.name}`)).rows[0].n
    const secret = read.name.endsWith('(bytea)') ? randomBytes(32) : randomBytes(32).toString('hex')
    return (await reader.query(`SELECT count(*)::int AS n FROM ${read.name.replace(/\(.*\)$/, '')}($1)`, [secret])).rows[0].n
  } catch (e: any) {
    if (e.code === '42501') return null
    throw new Error(`${read.name}: ${e.message}`)
  } finally {
    await reader.query('ROLLBACK')
  }
}

const whole = async (name: string): Promise<number> => (await su.query(`SELECT count(*)::int AS n FROM ${name}`)).rows[0].n

// Every object declared shared, a registry or a definer function, and
// what each view reads, to say which views read their reader's rows of
// what is declared: a view reading as its reader shows what its tables
// let its reader read, so it may show what any of them declares shared.
const declared = new Set<string>()
const reads = new Map<string, string[]>()
const shows = (name: string, seen = new Set<string>()): string | undefined => {
  if (seen.has(name)) return undefined
  seen.add(name)
  for (const r of reads.get(name) ?? []) {
    if (declared.has(r)) return r
    const through = shows(r, seen)
    if (through) return through
  }
}

before(async () => {
  await su.connect()
  reader = new pg.Client({ user: 'cella_app' })
  await reader.connect()
  const schemas: string[] = (await su.query(`SELECT nspname FROM pg_namespace WHERE nspname !~ '^(pg_|information_schema$)'`)).rows.map((r) => r.nspname)
  for (const schema of schemas) {
    const all: Read[] = (await su.query(OBJECTS, [schema])).rows
    for (const o of all) if (o.shared || (o.kind === 'function' && /^audience: keyed by /.test(o.comment ?? ''))) declared.add(o.name)
  }
  for (const { view, reads: r } of (await su.query(READS)).rows) reads.set(view, [...(reads.get(view) ?? []), r])
})

after(async () => {
  await reader.end()
  await su.end()
})

const tree = slices()

test('every feat and graft the tree holds owns a schema of the database, and every schema is a slice\'s, core\'s or a layer\'s', { skip: !walk.whole && 'the tree whole, read on a whole walk alone' }, async () => {
  const schemas: string[] = (
    await su.query(`SELECT nspname FROM pg_namespace WHERE nspname !~ '^(pg_|information_schema$)' ORDER BY 1`)
  ).rows.map((r) => r.nspname)
  const missing = [...tree].filter(([s, { sql }]) => !schemas.includes(s) && !retired(s, sql)).map(([s]) => s)
  assert.deepEqual(missing, [], 'a slice makes SQL in no schema of its name, so its denial test reads nothing of it')
  const astray = schemas.filter((s) => !tree.has(s) && !LAYERS.has(s) && !STRUCTURE.includes(s) && s !== PORT && s !== PEOPLE && s !== BLOBS && s !== FIELDS)
  assert.deepEqual(astray, [], 'a schema no slice owns escapes the denial test')
})

// Core's own schemas, and each slice's, on a whole walk; else the slices
// the diff reaches alone.
const core = walk.whole ? [[PORT, PORT] as const, [PEOPLE, PEOPLE] as const, [BLOBS, BLOBS] as const, [FIELDS, FIELDS] as const, ...STRUCTURE.map((s) => [s, s] as const)] : []
for (const [schema, name] of [...core, ...[...tree].filter(([, { name }]) => walk.slice(name)).map(([s, { name }]) => [s, name] as const)]) {
  test(`${name} shows a person with no mandate nothing but what it declares shared`, async (t) => {
    const slice = tree.get(schema)
    if (slice && retired(schema, slice.sql)) return t.skip('retired: its migrations drop its schema')
    const leaks: string[] = []
    const unproven: string[] = []
    const shared: string[] = []
    for (const read of (await su.query(OBJECTS, [schema])).rows as Read[]) {
      if (!read.granted || read.shared) continue
      if (read.kind === 'function') {
        if (!/^audience: keyed by [a-z_]+: /.test(read.comment ?? '')) {
          leaks.push(`${read.name} runs as its owner and returns rows, declared neither shared nor keyed`)
          continue
        }
        const n = await as(read)
        if (n) leaks.push(`${read.name} returns ${n} rows for a secret no one holds`)
        continue
      }
      const all = await whole(read.name)
      const n = await as(read)
      const through = read.kind === 'view' && read.invoker ? shows(read.name) : undefined
      if (n && through) shared.push(`${read.name} through ${through}`)
      else if (n) leaks.push(`${read.name} shows ${n} of its ${all} rows`)
      else if (n === 0 && all === 0) unproven.push(read.name)
    }
    if (shared.length) t.diagnostic(`shared, a view reading as its reader of what is declared shared: ${shared.join(', ')}`)
    if (unproven.length) t.diagnostic(`unproven, Lanterne leaves them empty: ${unproven.join(', ')}`)
    assert.deepEqual(leaks, [], `${nobody}, signed in with no mandate, reads past ${name}'s policies`)
  })
}

// A member of the scope, who holds the member role seated in the
// assembly, reads the whole structure: every row of each table and view
// of core's circles and its register of policies.
test('a member of the scope reads every row of the structure', { skip: !walk.whole && "core's, read on a whole walk alone" }, async () => {
  const member: string = (
    await su.query(
      `SELECT t.holder FROM circle.tenure t
       WHERE t.role = 'member' AND t.circle = circle.assembly() AND t.until IS NULL ORDER BY t.holder LIMIT 1`,
    )
  ).rows[0].holder
  const short: string[] = []
  for (const schema of STRUCTURE) {
    for (const read of (await su.query(OBJECTS, [schema])).rows as Read[]) {
      // A circle's unpublished view is its circle's, not the structure's
      // every member reads (`circle.view`).
      if (!read.granted || read.kind === 'function' || read.name === 'circle.view') continue
      const [all, n] = [await whole(read.name), await as(read, member)]
      if (n !== all) short.push(`${read.name} shows ${n} of its ${all} rows`)
    }
  }
  assert.deepEqual(short, [], `${member}, a member of the scope, reads short of the structure`)
})

const camille = 'camille@lanterne.example'

// Entry `n` opened through `cella.disclosed`, as `actor` reads it.
async function disclosed(n: number, actor: string) {
  await reader.query('BEGIN')
  try {
    await reader.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await reader.query('SELECT cella.disclosed($1) AS o', [n])).rows[0].o
  } finally {
    await reader.query('ROLLBACK')
  }
}

// A holder of the power `op` needs over `circle`, other than Camille, who
// writes the entries below, and the first of them that `also` lets.
async function holder(op: string, circle: string, also: (person: string) => Promise<boolean> = async () => true): Promise<string> {
  const people: string[] = (await su.query(`SELECT DISTINCT holder FROM circle.tenure WHERE until IS NULL AND holder <> $1 ORDER BY holder`, [camille])).rows.map((r) => r.holder)
  for (const person of people) {
    await reader.query('BEGIN')
    let may: boolean
    try {
      await reader.query(`SELECT set_config('cella.actor', $1, true)`, [person])
      may = (await reader.query('SELECT cella.may((SELECT p.power FROM cella.power p WHERE p.op = $1), $2) AS may', [op, circle])).rows[0].may
    } finally {
      await reader.query('ROLLBACK')
    }
    if (may && (await also(person))) return person
  }
  throw new Error(`no one but ${camille} holds the power ${op} needs over ${circle}`)
}

// Camille's writes, through the app's role, as the shell makes them.
const acting = (app: pg.Client) => (actor: string) => ({ db: lanterne(app, actor), actor, sign: sign(actor) })
async function writing<T>(run: (as: ReturnType<typeof acting>) => Promise<T>): Promise<T> {
  const app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  try {
    return await run(acting(app))
  } finally {
    await app.end()
  }
}

const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', out.state === 'refused' ? out.reason : '')
  return out.value as T
}
const head = async () => Number((await su.query('SELECT max(n) AS n FROM cella.log')).rows[0].n)

// An entry's payload opens through `cella.disclosed` to its writer, to a
// holder of the power its action needs, and to the person every
// commitment in it is about where it makes one. An entry that commits to
// no one opens to no one else: a person signed in who reads no motion
// reads neither a meeting's scheduling, which commits to no one, nor the
// title a tabling took from its motion as `named`, while Camille, who
// wrote both, and a holder of the tabling's power read them.
test('an entry that commits to no one opens to its writer and its power\'s holders, never to a person signed in with no mandate', async () => {
  const { scheduled, tabled, motion } = await writing(async (as) => {
    const { meeting } = settled(await schedule({ circle: 'coordination', title: 'Coordination, closed', day: '2027-01-15', time: '10:00', place: 'Studio' }, as(camille)))
    const scheduled = await head()
    const motion: { id: string; title: string } = (await su.query(`SELECT id, title FROM motion.motion WHERE circle = 'coordination' ORDER BY id LIMIT 1`)).rows[0]
    settled(await table({ meeting, motion: motion.id, title: '', presenter: 'Camille', minutes: 10 }, as(camille)))
    return { scheduled, tabled: await head(), motion }
  })
  const receipt = async (n: number) => (await su.query('SELECT receipt FROM cella.log WHERE n = $1', [n])).rows[0].receipt
  assert.equal((await su.query('SELECT count(*)::int AS n FROM vault.secret WHERE receipt = $1', [await receipt(scheduled)])).rows[0].n, 0, 'the scheduling commits to no one')

  assert.equal(await disclosed(scheduled, nobody), null, `${nobody} reads nothing of the scheduling`)
  assert.equal(await disclosed(tabled, nobody), null, `${nobody} reads nothing of the tabling, its motion's title among it`)
  assert.equal((await disclosed(scheduled, camille))?.title, 'Coordination, closed', 'Camille reads her scheduling back')
  assert.equal((await disclosed(tabled, camille))?.named, motion.title, 'Camille reads the title her tabling took')
  const adder = await holder('meeting:item:add', 'coordination')
  assert.equal((await disclosed(tabled, adder))?.named, motion.title, `${adder}, who holds adding an item's power over coordination, reads the title it took`)
})

// A holder of an entry's power reads it only where their mandate covers
// the circle its write names: Web's lead, whose scheduling mandate is
// scoped to their own circle, reads a meeting Camille schedules in Web
// and nothing of one she schedules in coordination, as their mandate
// opens Web's meetings and never coordination's.
test('a holder of an entry\'s power reads it only where their mandate covers the circle its write names', async () => {
  const [coordination, web] = await writing(async (as) => {
    settled(await schedule({ circle: 'coordination', title: 'Coordination, scoped', day: '2027-01-22', time: '10:00', place: 'Studio' }, as(camille)))
    const coordination = await head()
    settled(await schedule({ circle: 'web', title: 'Web, scoped', day: '2027-01-22', time: '14:00', place: 'Studio' }, as(camille)))
    return [coordination, await head()]
  })
  const covers = async (person: string, circle: string) => {
    await reader.query('BEGIN')
    try {
      await reader.query(`SELECT set_config('cella.actor', $1, true)`, [person])
      return (await reader.query(`SELECT cella.may('schedule-meeting', $1) AS may`, [circle])).rows[0].may as boolean
    } finally {
      await reader.query('ROLLBACK')
    }
  }
  const lead = await holder('meeting:meeting:schedule', 'web', async (person) => !(await covers(person, 'coordination')))
  assert.equal((await disclosed(web, lead))?.title, 'Web, scoped', `${lead}, who holds scheduling's power over Web, reads Web's scheduling`)
  assert.equal(await disclosed(coordination, lead), null, `${lead}, whose scheduling mandate covers Web alone, reads nothing of coordination's scheduling`)
  assert.equal((await disclosed(coordination, camille))?.title, 'Coordination, scoped', 'Camille reads her scheduling back')
})

// A holder of an entry's power reads it only where their mandate covers
// the owning circle of the record its write concerns, resolved before
// the power is asked as the power's guard resolved it, even where the
// write names no circle the reading could trust: a comment's is its
// task's, read from the task (`task.owning_comment`). With discussing's
// mandate scoped to Brand, a person who holds it reads a comment Camille
// posts on a Brand task and nothing of one she posts on a coordination
// task; and once the Brand comment is gone, its circle resolves to none,
// and its entry opens to no holder, only to Camille. Both changes are
// made past the triggers, in one transaction rolled back, so the log
// still folds to the state.
test('a holder of an entry\'s power reads it only where their mandate covers the circle of the record its write concerns, even where the write names no circle', async () => {
  const task = async (circle: string): Promise<string> => (await su.query(`SELECT id FROM task.task WHERE circle = $1 ORDER BY id LIMIT 1`, [circle])).rows[0].id
  const [brand, coordination] = await writing(async (as) => {
    const posted = async (circle: string) => {
      const { comment } = settled(await post({ task: await task(circle), parent: null, text: `A note on ${circle}'s task` }, as(camille)))
      return { n: await head(), comment }
    }
    return [await posted('brand'), await posted('coordination')]
  })
  await su.query('BEGIN')
  try {
    const as = async (actor: string, sql: string, args: unknown[]) => {
      await su.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
      return (await su.query(sql, args)).rows[0]
    }
    const opened = async (n: number, actor: string) => (await as(actor, 'SELECT cella.disclosed($1) AS o', [n])).o
    await su.query('SET LOCAL session_replication_role = replica')
    await su.query(`UPDATE circle.mandate SET scope = 'brand' WHERE power = 'discuss' AND scope IS NULL`)
    const people: string[] = (await su.query(`SELECT DISTINCT holder FROM circle.tenure WHERE until IS NULL AND holder <> $1 ORDER BY holder`, [camille])).rows.map((r) => r.holder)
    let member = ''
    for (const person of people) {
      const { here, there } = await as(person, `SELECT cella.may('discuss', 'brand') AS here, cella.may('discuss', 'coordination') AS there`, [])
      if (here && !there) {
        member = person
        break
      }
    }
    assert.ok(member, 'someone but Camille holds discussing over Brand and not over coordination')
    assert.equal((await opened(brand.n, member))?.text, "A note on brand's task", `${member}, who holds discussing over Brand, reads the comment on Brand's task`)
    assert.equal(await opened(coordination.n, member), null, `${member}, whose discussing covers Brand alone, reads nothing of the comment on coordination's task`)
    await su.query('DELETE FROM task.comment WHERE id = $1', [brand.comment])
    assert.equal(await opened(brand.n, member), null, `${member} reads nothing of a comment whose task's circle cannot be resolved`)
    assert.equal((await opened(brand.n, camille))?.text, "A note on brand's task", 'Camille reads her comment back')
  } finally {
    await su.query('ROLLBACK')
  }
})
