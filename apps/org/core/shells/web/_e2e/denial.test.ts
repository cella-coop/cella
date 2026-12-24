// The denial scenario, generated for every slice: on a seeded Lanterne,
// a person signed in who holds no mandate and is no member reads every
// table, view and row-returning definer function each feat and graft
// makes, and core's structure, and sees no row but those its slice declares
// shared and its registries, and a view reading as its reader shows a
// row only where every object it reads is declared shared or shows them
// none; a member of the scope reads the structure whole, and a
// non-member seated in a circle no more of it than a person with no
// seat. Every link table a graft declares has its own case: a reader of
// one end reads no row of it, sees the link through core's
// `circle.linked` and its other end only as Restricted, and each read
// is judged again once a record it names moves to another circle. No
// slice opts in: the slices are read from the tree and
// their objects from the database, and a slice whose schema the database
// lacks, or a schema no slice owns, fails. What Lanterne leaves empty
// denies nothing, and is named unproven. An entry that commits to no one
// opens to its writer and its power's holders alone, never to a person
// signed in who reads none of its records, and a holder reads it only
// where their mandate covers the owning circle of the record its write
// concerns, even where the write names no circle. A custom field and
// its value read only where their record does, whoever calls field's
// reads and whatever they name, and in the analytics shell too, a record
// that moves circle taking its values with it. Under `cella test e2e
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
import { schedule as scheduling } from '@cella/org-meeting/api'
import { postComment } from '@cella/org-task/api'
import { ask, single, write, type Query } from '@cella/org-db'
import { addItem as tabling } from '@cella/org-graft-meeting-motion/api'
import { saving } from '@cella/org-report/api'
import { define as defining, fillValue as filling, slice as fields } from '@cella/org-field/api'
import { scoped } from '@cella/org-analytics/api'
import { reader as lanterne, sign } from './lanterne.ts'
import { reading } from './port.ts'
import * as walk from './walk.ts'

// Task's comment, posted as a call of one, answering its write's outcome.
const post = single(postComment)
const schedule = single(scheduling)
const table = single(tabling)
const define = single(defining)
const fill = single(filling)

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

// What each view reads that holds rows, by name: a table, a view, or a
// function returning rows, never one of Postgres's own, such as `unnest`,
// which only reshapes what it is given, nor one returning a value, which
// filters or computes and shows no row of its own.
const READS = `
  SELECT DISTINCT r.ev_class::regclass::text AS view,
         CASE d.refclassid WHEN 'pg_class'::regclass THEN d.refobjid::regclass::text ELSE d.refobjid::regprocedure::text END AS reads
  FROM pg_rewrite r JOIN pg_depend d ON d.classid = 'pg_rewrite'::regclass AND d.objid = r.oid
  LEFT JOIN pg_class c ON d.refclassid = 'pg_class'::regclass AND c.oid = d.refobjid
  LEFT JOIN pg_proc p ON d.refclassid = 'pg_proc'::regclass AND p.oid = d.refobjid
  WHERE d.refobjid <> r.ev_class
    AND (c.relkind IN ('r', 'p', 'v', 'm')
         OR (p.pronamespace <> 'pg_catalog'::regnamespace
             AND (p.proretset OR p.prorettype = 'record'::regtype OR p.prorettype IN (SELECT oid FROM pg_type WHERE typtype = 'c'))))`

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

// Every object declared shared, a registry, a view or a definer
// function, and what each view reads, to say which views read their
// reader's rows of what is declared: a view reading as its reader shows
// what its tables let its reader read, so it may show what any of them
// declares shared. A function keyed by a secret is no share to a view,
// which supplies the key itself.
const declared = new Set<string>()
const keyed = new Set<string>()
const reads = new Map<string, string[]>()
const objects = new Map<string, Read>()
const shows = (name: string, seen = new Set<string>()): string | undefined => {
  if (seen.has(name)) return undefined
  seen.add(name)
  for (const r of reads.get(name) ?? []) {
    if (declared.has(r)) return r
    const through = shows(r, seen)
    if (through) return through
  }
}

// What a view reading as its reader shows rows of that no share owes:
// each object it reads, directly or through another such view, is
// declared shared or shows the person no row, proven only where it holds
// rows they are denied. One that shows them a row is named, and so is
// one not proven, an empty one or a function the test cannot call, since
// either may show a row the share does not owe.
async function owed(view: string, seen = new Set<string>([view])): Promise<string[]> {
  const out: string[] = []
  for (const r of reads.get(view) ?? []) {
    if (declared.has(r) || seen.has(r)) continue
    seen.add(r)
    if (keyed.has(r)) {
      out.push(`${r}, keyed by a secret the view supplies`)
      continue
    }
    const o = objects.get(r)
    if (!o || o.kind === 'function') {
      out.push(`${r}, a function the test cannot call`)
      continue
    }
    const n = await as(o)
    if (n === null) continue
    if (n === 0) {
      if ((await whole(r)) === 0) out.push(`${r}, which Lanterne leaves empty`)
      continue
    }
    if (o.kind === 'view' && o.invoker) out.push(...(await owed(r, seen)))
    else out.push(`${r}, which is not shared and shows ${n} of its ${await whole(r)} rows`)
  }
  return out
}

before(async () => {
  await su.connect()
  reader = new pg.Client({ user: 'cella_app' })
  await reader.connect()
  // Lanterne seeds no saved report, so Camille saves one, through report's
  // own write, the notary and its guards: report.listed shows the reports
  // the feat draws, a registry, beside the members' own, and only a row of
  // them proves it shows none to a person who reads no circle.
  await writing(async (as) => {
    const definition = { from: { e: 'expense.expenses' }, fields: ['e.id'], order: ['e.id'], columns: ['e.id'] }
    settled(await write(as(camille), saving({ id: 'denial-expenses', title: 'Expenses, for the denial test', caption: '', definition }, camille)))
  })
  const schemas: string[] = (await su.query(`SELECT nspname FROM pg_namespace WHERE nspname !~ '^(pg_|information_schema$)'`)).rows.map((r) => r.nspname)
  for (const schema of schemas) {
    const all: Read[] = (await su.query(OBJECTS, [schema])).rows
    for (const o of all) {
      objects.set(o.name, o)
      if (o.shared) declared.add(o.name)
      else if (o.kind === 'function' && /^audience: keyed by /.test(o.comment ?? '')) keyed.add(o.name)
    }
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
        // Core's read of a link by any of its ends shows the person no
        // row of any link, since they read no end of one; a table that
        // is no link it refuses.
        if (/^audience: readers of any end of the link: /.test(read.comment ?? '')) {
          const fn = read.name.replace(/\(.*\)$/, '')
          for (const { link } of (await su.query<{ link: string }>(`SELECT p.polrelid::regclass::text AS link FROM pg_policy p WHERE p.polname = 'ends_links' ORDER BY 1`)).rows) {
            const n = await as({ kind: 'view', name: `${fn}(NULL::${link})` } as Read)
            if (n) leaks.push(`${read.name} shows ${n} rows of ${link}`)
            else if (n === 0 && (await whole(link)) === 0) unproven.push(`${read.name} of ${link}`)
          }
          continue
        }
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
      if (n && through) {
        const past = await owed(read.name)
        if (past.length) leaks.push(`${read.name} shows ${n} of its ${all} rows through ${through}, and reads ${past.join(', ')}`)
        else shared.push(`${read.name} through ${through}`)
      } else if (n) leaks.push(`${read.name} shows ${n} of its ${all} rows`)
      else if (n === 0 && all === 0) unproven.push(read.name)
    }
    if (shared.length) t.diagnostic(`shared, a view reading as its reader of what is declared shared: ${shared.join(', ')}`)
    if (unproven.length) t.diagnostic(`unproven, Lanterne leaves them empty: ${unproven.join(', ')}`)
    assert.deepEqual(leaks, [], `${nobody}, signed in with no mandate, reads past ${name}'s policies`)
  })
}

// The hole the test closes: a view reading as its reader that joins a
// registry to a table no policy guards shows the person that table's
// rows, and is a leak naming the table, though it reads what is declared
// shared; and so is a view of it, reading the registry too, and one
// reading a view that runs as its owner over it, naming that view. One
// that joins the registry to a table nothing proves denied, as an empty
// one, is named too, since a row there may be shown; and one calling a
// function keyed by a secret it supplies itself names the function,
// since it hands every reader the key. One joining the registry to a
// table whose every row is denied passes: each row it shows is owed to
// the registry. Made in `public`, which no slice's walk reads, and
// dropped.
test('a view reading as its reader passes only where every row it shows is owed to a registry, else naming what shows it', async () => {
  let registry = ''
  for (const d of declared) if (!registry && objects.get(d)?.kind === 'table' && (await whole(d)) > 0) registry = d
  assert.ok(registry, 'some registry holds rows')
  await su.query(`CREATE TABLE public.denial_open (x int); INSERT INTO public.denial_open VALUES (1);
    CREATE TABLE public.denial_empty (x int); ALTER TABLE public.denial_empty ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
    CREATE TABLE public.denial_denied (x int); INSERT INTO public.denial_denied VALUES (1);
    ALTER TABLE public.denial_denied ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
    GRANT SELECT ON public.denial_open, public.denial_empty, public.denial_denied TO cella_app;
    CREATE FUNCTION public.denial_keyed(secret text) RETURNS SETOF int LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT x FROM public.denial_open WHERE secret = 'held' $$;
    COMMENT ON FUNCTION public.denial_keyed(text) IS 'audience: keyed by secret: the open table, for whoever holds its secret';
    REVOKE EXECUTE ON FUNCTION public.denial_keyed(text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.denial_keyed(text) TO cella_app;
    CREATE VIEW public.denial_joined WITH (security_invoker = true) AS SELECT o.x FROM ${registry} r CROSS JOIN public.denial_open o;
    CREATE VIEW public.denial_left WITH (security_invoker = true) AS SELECT e.x FROM ${registry} r LEFT JOIN public.denial_empty e ON true;
    CREATE VIEW public.denial_unlocked WITH (security_invoker = true) AS SELECT k.x FROM ${registry} r CROSS JOIN public.denial_keyed('held') k(x);
    CREATE VIEW public.denial_above WITH (security_invoker = true) AS SELECT j.x FROM ${registry} r CROSS JOIN public.denial_joined j;
    CREATE VIEW public.denial_owned AS SELECT x FROM public.denial_joined;
    CREATE VIEW public.denial_past WITH (security_invoker = true) AS SELECT w.x FROM ${registry} r CROSS JOIN public.denial_owned w;
    CREATE VIEW public.denial_kept WITH (security_invoker = true) AS SELECT d.x FROM ${registry} r LEFT JOIN public.denial_denied d ON true;
    GRANT SELECT ON public.denial_joined, public.denial_left, public.denial_unlocked, public.denial_above,
      public.denial_owned, public.denial_past, public.denial_kept TO cella_app`)
  const tables = ['open', 'empty', 'denied']
  const views = ['joined', 'left', 'unlocked', 'above', 'owned', 'past', 'kept']
  const names = (
    await su.query(`SELECT n::regclass::text AS name FROM unnest($1::text[]) WITH ORDINALITY AS u(n, i) ORDER BY i`, [[...tables, ...views].map((t) => `public.denial_${t}`)])
  ).rows.map((r) => r.name)
  const [open, empty, denied, joined, left, unlocked, above, owned, past, kept] = names
  const key: string = (await su.query(`SELECT 'public.denial_keyed(text)'::regprocedure::text AS name`)).rows[0].name
  try {
    for (const view of names.slice(tables.length)) reads.set(view, (await su.query(`SELECT reads FROM (${READS}) r WHERE view = $1`, [view])).rows.map((r) => r.reads))
    for (const o of (await su.query(OBJECTS, ['public'])).rows as Read[]) if (names.includes(o.name) || o.name === key) objects.set(o.name, o)
    assert.equal(objects.get(key)?.comment?.startsWith('audience: keyed by '), true, 'the function is keyed by a secret')
    keyed.add(key)
    const view = async (name: string) => (await as({ kind: 'view', name } as Read)) ?? 0
    for (const v of [joined, left, unlocked, above, past, kept]) {
      assert.equal(shows(v), registry, `${v} reads the registry`)
      assert.ok((await view(v)) > 0, `${v} shows the person rows`)
    }
    assert.deepEqual(await owed(joined), [`${open}, which is not shared and shows 1 of its 1 rows`])
    assert.deepEqual(await owed(left), [`${empty}, which Lanterne leaves empty`])
    assert.deepEqual(await owed(unlocked), [`${key}, keyed by a secret the view supplies`])
    assert.deepEqual(await owed(above), [`${open}, which is not shared and shows 1 of its 1 rows`], 'a view of the leaking view names the table it leaks')
    const n = await whole(owned)
    assert.deepEqual(await owed(past), [`${owned}, which is not shared and shows ${n} of its ${n} rows`], 'a view over one running as its owner names that view')
    assert.deepEqual(await owed(kept), [], 'a table whose every row is denied owes the person nothing')
  } finally {
    for (const name of names.slice(tables.length)) reads.delete(name)
    for (const name of [...names, key]) objects.delete(name)
    keyed.delete(key)
    await su.query(`DROP VIEW public.denial_past, public.denial_kept, public.denial_owned, public.denial_above, public.denial_unlocked, public.denial_left, public.denial_joined;
      DROP FUNCTION public.denial_keyed(text); DROP TABLE public.denial_open, public.denial_empty, public.denial_denied`)
  }
})

// A link, read by a reader of exactly one of its ends, generated for
// every link table a graft declares, which no graft opts into or out of:
// on a row of it, a person Lanterne seats reads the table's row only
// where they read every end, and core's `circle.linked` shows them the
// link where they read any, so a reader of one end sees the link from it
// and its other end, which shows them no row, only as Restricted. A link
// stands when a record it names moves to another circle, and each read
// of it is judged again against the circle the record holds now: each
// end whose record some person reads in one circle and not in another is
// placed where they read it, the other ends where they read them not and
// then where they do, and moved where they read it no longer, the table
// and `circle.linked` read as them before the move and after it. A
// record that reads alike wherever it lies, as a pay run does, no move
// judges, and its link is named so. Every record is placed and moved past
// the triggers, as a fold writes a row, in a transaction rolled back. A
// link table Lanterne leaves empty denies nothing, and is named unproven.
type End = { column: string; table: string; key: string; type: string }

// The link tables each slice's SQL declares, commented
// `'link: <column> = <schema>.<table>.<key>, …'`.
const linksOf = (sql: string): string[] =>
  readdirSync(sql)
    .filter((f) => f.endsWith('.sql'))
    .flatMap((f) => [...readFileSync(join(sql, f), 'utf8').matchAll(/COMMENT ON TABLE ([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*) IS\s+'link:/g)].map((m) => m[1]))
const declaredLinks = [...tree].flatMap(([, { name, sql }]) => linksOf(sql).map((link) => ({ name, link })))

// The ends a link table declares, each with its key's type, so a key is
// read by its index.
async function ending(link: string): Promise<End[]> {
  const said: string = (await su.query(`SELECT obj_description($1::regclass, 'pg_class') AS said`, [link])).rows[0].said
  const out: End[] = []
  for (const part of said.slice('link:'.length).split(',')) {
    const [, column, table, key] = part.trim().match(/^([a-z_][a-z0-9_]*)\s*=\s*([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)$/) ?? []
    assert.ok(column, `${link} declares an end it cannot parse: ${part.trim()}`)
    const type: string = (await su.query(`SELECT format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attname = $2`, [table, key])).rows[0].type
    out.push({ column, table, key, type })
  }
  return out
}

// What `actor` reads, as the app's role, inside the superuser's
// transaction, so the records it placed past the triggers are read where
// they now are; an error rolls back to before it, and is thrown.
async function seeing<T>(actor: string, run: () => Promise<T>): Promise<T> {
  await su.query('SAVEPOINT seeing; SET LOCAL ROLE cella_app')
  try {
    await su.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    const out = await run()
    await su.query('RESET ROLE; RELEASE SAVEPOINT seeing')
    return out
  } catch (e) {
    await su.query('ROLLBACK TO SAVEPOINT seeing; RESET ROLE')
    throw e
  }
}

// How many rows of `from` match the link `row`, as the superuser reads.
async function matching(from: string, ends: End[], row: string[]): Promise<number> {
  const where = ends.map((e, j) => `l.${e.column} = $${j + 1}::${e.type}`).join(' AND ')
  return (await su.query(`SELECT count(*)::int AS n FROM ${from} l WHERE ${where}`, row)).rows[0].n
}

// The record `key` of `end` placed in `circle`.
const place = (end: End, key: string, circle: string) => su.query(`UPDATE ${end.table} SET circle = $1 WHERE ${end.key} = $2::${end.type}`, [circle, key])

// The circles in which `actor` reads the record `key` of `end`, and
// those in which they do not, each found by placing it there.
async function placings(end: End, key: string, actor: string, circles: string[]): Promise<{ read: string[]; unread: string[] }> {
  const out = { read: [] as string[], unread: [] as string[] }
  for (const circle of circles) {
    await su.query('SAVEPOINT placed')
    try {
      await place(end, key, circle)
      const n = await seeing(actor, async () => (await su.query(`SELECT count(*)::int AS n FROM ${end.table} WHERE ${end.key} = $1::${end.type}`, [key])).rows[0].n)
      out[n ? 'read' : 'unread'].push(circle)
    } finally {
      await su.query('ROLLBACK TO SAVEPOINT placed')
    }
  }
  return out
}

for (const { name, link } of declaredLinks.filter(({ name }) => walk.slice(name))) {
  test(`${name}'s link ${link} shows a reader of one end its other only as Restricted, and is judged again where a record it names moves`, async (t) => {
    const ends = await ending(link)
    const columns = ends.map((e) => `${e.column}::text`).join(', ')
    const row: string[] | undefined = (
      await su.query({ text: `SELECT ${columns} FROM ${link} WHERE ${ends.map((e) => `${e.column} IS NOT NULL`).join(' AND ')} ORDER BY ${columns} LIMIT 1`, rowMode: 'array' })
    ).rows[0]
    if (!row) {
      t.diagnostic(`unproven, Lanterne leaves it empty: ${link}`)
      return t.skip(`unproven: Lanterne seeds no row of ${link}`)
    }
    const people: string[] = (
      await su.query(`SELECT holder AS person FROM circle.tenure WHERE until IS NULL UNION SELECT member FROM circle.seat WHERE until IS NULL ORDER BY 1`)
    ).rows.map((r) => r.person)
    const circles: string[] = (await su.query(`SELECT id FROM circle.circle ORDER BY id`)).rows.map((r) => r.id)
    const linked = `circle.linked(NULL::${link})`
    // What `person` reads of the link where its records lie now: the
    // table shows it where they read every end, `circle.linked` where
    // they read any, and an end they do not read shows them no row, so
    // it is Restricted to them.
    const holds = async (person: string, where: string): Promise<boolean[]> => {
      const read: boolean[] = []
      for (const [j, e] of ends.entries()) {
        read.push((await seeing(person, async () => (await su.query(`SELECT count(*)::int AS n FROM ${e.table} WHERE ${e.key} = $1::${e.type}`, [row[j]])).rows[0].n)) > 0)
      }
      const said = `${person}, who reads ${ends.map((e, j) => `${read[j] ? '' : 'not '}${e.table} ${row[j]}`).join(' and ')} ${where},`
      const [every, any] = [read.every(Boolean), read.some(Boolean)]
      assert.equal(await seeing(person, () => matching(link, ends, row)), every ? 1 : 0, `${said} ${every ? 'reads' : 'reads no row of'} ${link}`)
      assert.equal(await seeing(person, () => matching(linked, ends, row)), any ? 1 : 0, `${said} ${any ? 'sees' : 'sees nothing of'} the link through circle.linked`)
      return read
    }
    let restricted = ends.length === 1
    let rejudged = false
    // Whether any end's record reads by its circle to some person: one
    // that reads alike wherever it lies, as a pay run does, no move judges.
    let follows = false
    const placed: string[] = []
    await su.query('BEGIN')
    try {
      await su.query('SET LOCAL session_replication_role = replica')
      for (const person of people) {
        const lies: { read: string[]; unread: string[] }[] = []
        for (const [j, e] of ends.entries()) lies.push(await placings(e, row[j], person, circles))
        placed.push(`${person}: ${ends.map((e, j) => `${e.table} read in ${lies[j].read.length} circles of ${circles.length}`).join(', ')}`)
        if ((await holds(person, 'where Lanterne places them')).filter(Boolean).length === 1) restricted = true
        for (const [z, moving] of ends.entries()) {
          const { read, unread } = lies[z]
          if (!read.length || !unread.length) continue
          follows = true
          // The other ends where the person reads them not, and then
          // where they do, each where it can; the record `moving` placed
          // where they read it, then moved where they read it no longer.
          for (const others of ['unread', 'read'] as const) {
            await su.query('SAVEPOINT judged')
            try {
              for (const [j, e] of ends.entries()) if (j !== z) await place(e, row[j], lies[j][others][0] ?? lies[j][others === 'read' ? 'unread' : 'read'][0])
              await place(moving, row[z], read[0])
              const before = await holds(person, `with ${moving.table} ${row[z]} in ${read[0]}`)
              await place(moving, row[z], unread[0])
              assert.equal(await matching(link, ends, row), 1, `${link}'s link stands as ${moving.table} ${row[z]} moves from ${read[0]} to ${unread[0]}`)
              const after = await holds(person, `once ${moving.table} ${row[z]} moves to ${unread[0]}`)
              rejudged = true
              if ([before, after].some((r) => r.filter(Boolean).length === 1)) restricted = true
            } finally {
              await su.query('ROLLBACK TO SAVEPOINT judged')
            }
          }
        }
        if (restricted && rejudged) {
          t.diagnostic(`${person} reads ${row.join(', ')} by one end, and its moves are judged again`)
          return
        }
      }
      if (restricted && !follows) {
        t.diagnostic(`no record of ${link}'s ends reads by its circle to a person Lanterne seats, so no move judges it again: ${placed.join('; ')}`)
        return
      }
      assert.fail(
        `no person Lanterne seats ${rejudged ? `reads exactly one end of ${link}` : `reads a record of ${link} in some circles and not in others`}, so its denial is unproven: ${placed.join('; ')}`,
      )
    } finally {
      await su.query('ROLLBACK')
    }
  })
}

// Every link table the database holds is one a slice's SQL declares, so
// none escapes the case above.
test('every link table the database holds is declared in a slice\'s SQL, so each has its generated case', { skip: !walk.whole && 'the tree whole, read on a whole walk alone' }, async () => {
  const held: string[] = (await su.query(`SELECT p.polrelid::regclass::text AS link FROM pg_policy p WHERE p.polname = 'ends_links' ORDER BY 1`)).rows.map((r) => r.link)
  assert.ok(held.length, 'some graft declares a link table')
  assert.deepEqual(held.filter((l) => !declaredLinks.some(({ link }) => link === l)), [], 'a link table no slice\'s SQL declares has no generated case')
})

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

// A person signed in who sits in a circle and is no member of the scope
// reads none of the structure, not even their own seats, the circles and
// roles those name or the mandates on their roles: no row past what a
// person with no seat reads, which is only what the coop publishes
// ([circle](../../../feats/circle/index.md#who-reads-the-structure)).
test('a non-member seated in a circle reads no more of the structure than a person with no seat', { skip: !walk.whole && "core's, read on a whole walk alone" }, async () => {
  const seated: string | undefined = (
    await su.query(
      `SELECT DISTINCT s.member FROM circle.seat s
       WHERE s.until IS NULL AND NOT EXISTS (
         SELECT FROM circle.tenure t
         WHERE t.holder = s.member AND t.role = 'member' AND t.circle = circle.assembly() AND t.until IS NULL)
       ORDER BY 1 LIMIT 1`,
    )
  ).rows[0]?.member
  assert.ok(seated, 'Lanterne seats some person who is no member')
  const past: string[] = []
  for (const schema of STRUCTURE) {
    for (const read of (await su.query(OBJECTS, [schema])).rows as Read[]) {
      // A circle's unpublished view is its circle's, read by who sits in
      // it, not the structure's (`circle.view`).
      if (!read.granted || read.shared || read.kind === 'function' || read.name === 'circle.view') continue
      const [n, none] = [await as(read, seated), await as(read, nobody)]
      if (n !== none) past.push(`${read.name} shows ${n} rows, where a person with no seat reads ${none}`)
    }
  }
  assert.deepEqual(past, [], `${seated}, seated and no member, reads the structure past what the coop publishes`)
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

// Field's reads judge each record's own read themselves, whatever their
// caller names: Hugo defines a brief on Brand's tasks and Sofia fills it on
// one. Inès, who reads Web's tasks and none of Brand's, connected as the
// app, asks `field.fields`, `field.valued` and `field.defined` for that
// task and for Brand's tasks by name, and reads no field and no value of
// them, nor may she set her connection to say it writes, nor does a person
// signed in with no mandate; Sofia reads them. No read takes a circle
// from its caller.
test('a reader who cannot read a task reads no custom field or value of it, calling field\'s reads directly', async () => {
  const ines = 'ines@lanterne.example'
  const sofia = 'sofia@lanterne.example'
  const task = (await su.query(`SELECT id FROM task.task WHERE circle = 'brand' ORDER BY length(id) DESC, id DESC LIMIT 1`)).rows[0].id as string
  const ref = `tasks/${task}`
  const field = await writing(async (as) => {
    settled(await define({ circle: 'brand', kind: 'tasks', name: 'Direct brief', type: 'text' }, as('hugo@lanterne.example')))
    const field = (await su.query(`SELECT id FROM field.field WHERE name = 'Direct brief'`)).rows[0].id as string
    settled(await fill({ field, record: ref, value: 'For print' }, as(sofia)))
    return field
  })
  const asks = async (actor: string) => {
    await reader.query('BEGIN')
    try {
      await reader.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
      const one = async <R>(sql: string, args: unknown[]) => (await reader.query(sql, args)).rows[0].r as R
      return {
        fields: (await one<{ id: string; value: unknown }[]>('SELECT field.fields($1) AS r', [ref])).filter((f) => f.id === field).map((f) => f.value),
        valued: (await one<Record<string, Record<string, unknown>>>('SELECT field.valued($1::text[]) AS r', [[ref]]))[ref]?.[field] ?? null,
        defined: (await one<{ id: string }[]>('SELECT field.defined($1) AS r', ['tasks'])).some((f) => f.id === field),
      }
    } finally {
      await reader.query('ROLLBACK')
    }
  }
  assert.deepEqual(await asks(sofia), { fields: ['For print'], valued: 'For print', defined: true }, 'Sofia, who reads Brand\'s tasks, reads its brief')
  assert.deepEqual(await asks(ines), { fields: [], valued: null, defined: false }, 'Inès, who reads none of Brand\'s tasks, reads no field and no value of one')
  assert.deepEqual(await asks(nobody), { fields: [], valued: null, defined: false }, `${nobody} reads none`)
  await reader.query('BEGIN')
  try {
    await assert.rejects(reader.query(`SELECT set_config('cella.writing', 'on', true)`), /permission denied to set parameter "cella.writing"/, 'Inès cannot set her connection to say it writes')
  } finally {
    await reader.query('ROLLBACK')
  }
  await assert.rejects(reader.query(`SELECT field.fields($1, 'brand')`, [ref]), /does not exist/)
  await assert.rejects(reader.query(`SELECT field.valued($1::text[], ARRAY['brand'])`, [[ref]]), /does not exist/)
  await assert.rejects(reader.query(`SELECT field.defined('tasks', ARRAY['brand'])`), /does not exist/)
})

// An entry's payload opens through `cella.disclosed` to its writer, to a
// holder of the power its action needs, and to the person every
// commitment in it is about where it makes one. An entry that commits to
// no one opens to no one else: a person signed in who reads no motion
// reads neither a meeting's scheduling, which commits to no one, nor a
// tabling, the item and the motion it tables, while Camille, who wrote
// both, and a holder of the tabling's power read them.
test('an entry that commits to no one opens to its writer and its power\'s holders, never to a person signed in with no mandate', async () => {
  const { scheduled, tabled, motion } = await writing(async (as) => {
    const { meeting } = settled(await schedule({ circle: 'coordination', title: 'Coordination, closed', day: '2027-01-15', time: '10:00', place: 'Studio' }, as(camille)))
    const scheduled = await head()
    const motion: { id: string; title: string } = (await su.query(`SELECT id, title FROM motion.motion WHERE circle = 'coordination' ORDER BY id LIMIT 1`)).rows[0]
    settled(await table({ meeting, motion: motion.id, title: 'The motion', presenter: 'Camille', minutes: 10 }, as(camille)))
    return { scheduled, tabled: await head(), motion }
  })
  const receipt = async (n: number) => (await su.query('SELECT receipt FROM cella.log WHERE n = $1', [n])).rows[0].receipt
  assert.equal((await su.query('SELECT count(*)::int AS n FROM vault.secret WHERE receipt = $1', [await receipt(scheduled)])).rows[0].n, 0, 'the scheduling commits to no one')

  assert.equal(await disclosed(scheduled, nobody), null, `${nobody} reads nothing of the scheduling`)
  assert.equal(await disclosed(tabled, nobody), null, `${nobody} reads nothing of the tabling, the motion it tables among it`)
  assert.equal((await disclosed(scheduled, camille))?.title, 'Coordination, closed', 'Camille reads her scheduling back')
  assert.equal((await disclosed(tabled, camille))?.motion, motion.id, 'Camille reads the motion her tabling tables')
  const adder = await holder('meeting:item:add', 'coordination')
  assert.equal((await disclosed(tabled, adder))?.motion, motion.id, `${adder}, who holds adding an item's power over coordination, reads the motion it tables`)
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

// A custom field's value is read only where its record is: Hugo defines a
// print budget on Brand's tasks and Sofia fills it on one, and neither
// Inès, who reads Web's tasks and none of Brand's, nor a person signed in
// with no mandate reads that value, through field's view, which no app
// connection reads, or in the analytics shell, through the port the web
// shell serves its published query by, alone or joined to its task;
// Sofia reads it there.
test('a reader who cannot read a task reads no custom value of it, through the view or in the analytics shell', async () => {
  const ines = 'ines@lanterne.example'
  const sofia = 'sofia@lanterne.example'
  const task = (await su.query(`SELECT id FROM task.task WHERE circle = 'brand' ORDER BY length(id), id LIMIT 1`)).rows[0].id as string
  await writing(async (as) => {
    settled(await define({ circle: 'brand', kind: 'tasks', name: 'Denied budget', type: 'money' }, as('hugo@lanterne.example')))
    const field = (await su.query(`SELECT id FROM field.field WHERE name = 'Denied budget'`)).rows[0].id as string
    settled(await fill({ field, record: `tasks/${task}`, value: { amount: 99000, currency: 'EUR' } }, as(sofia)))
  })
  const values = fields.queries?.values as Query
  assert.equal(await as({ kind: 'view', name: 'field.values', comment: null, shared: false, invoker: false, granted: false }, ines), null, 'no app connection reads field\'s view')
  await assert.rejects(ask(lanterne(reader, ines), values, {}), /field.values is published .* read through the analytics port/)

  const shell = await reading(su, 53, '2026-10-24')
  try {
    const port = (actor: string) => scoped(shell.analytics, lanterne(reader, actor))
    const budgets = async (actor: string) => {
      const alone = await port(actor).run({ from: { v: values.view }, fields: ['v.ref'], where: [{ field: 'v.ref', op: '=', value: `tasks/${task}` }] })
      const joined = await port(actor).run({ from: { t: 'task.tasks', v: values.view }, join: [['v.record', 't.id']], fields: ['t.id', 'v.amount'], where: [{ field: 'v.name', op: '=', value: 'Denied budget' }] })
      return { alone: alone.rows.length, joined: joined.rows.length }
    }
    assert.deepEqual(await budgets(sofia), { alone: 1, joined: 1 }, 'Sofia, who reads Brand\'s tasks, reads its budget')
    assert.deepEqual(await budgets(ines), { alone: 0, joined: 0 }, 'Inès, who reads none of Brand\'s tasks, reads no value of one')
    assert.deepEqual(await budgets(nobody), { alone: 0, joined: 0 }, `${nobody} reads no value at all`)
  } finally {
    shell.stop()
  }
})

// A custom field's value reads where its record reads now, never by the
// circle kept at its fill: Yusuf defines a hand-off on Web's tasks and
// Léa fills it on one, which Inès, who reads Web's tasks and none of
// Brand's, reads in the analytics shell, alone and joined to its task;
// then the task moves to Brand, and Sofia, who reads Brand's tasks, reads
// its value there, and Inès no longer does. No command moves a task's
// circle today, so the test moves it as its own setup writes state, past
// its triggers and the log, and moves it back after, so the scenario's log
// still folds to it. No app connection learns where the task lives by
// the function the view reads its circle by.
test('a filled task that moves circle takes its custom value with it: its new circle\'s reader reads it, and its old one\'s no longer does', async () => {
  const ines = 'ines@lanterne.example'
  const sofia = 'sofia@lanterne.example'
  const task = (await su.query(`SELECT id FROM task.task WHERE circle = 'web' ORDER BY length(id), id LIMIT 1`)).rows[0].id as string
  await writing(async (as) => {
    settled(await define({ circle: 'web', kind: 'tasks', name: 'Moved hand-off', type: 'date' }, as('yusuf@lanterne.example')))
    const field = (await su.query(`SELECT id FROM field.field WHERE name = 'Moved hand-off'`)).rows[0].id as string
    settled(await fill({ field, record: `tasks/${task}`, value: '2026-11-02' }, as('lea@lanterne.example')))
  })
  const move = async (circle: string) => {
    await su.query('BEGIN')
    await su.query('SET LOCAL cella.unbound = on')
    await su.query('SET LOCAL session_replication_role = replica')
    await su.query('UPDATE task.task SET circle = $1 WHERE id = $2', [circle, task])
    await su.query('COMMIT')
  }
  // Where a record lives is no app connection's to ask past its read:
  // field.circled, which the view reads a value's circle by, is the
  // analytics role's alone.
  await assert.rejects(reader.query(`SELECT field.circled($1)`, [`tasks/${task}`]), /permission denied for function circled/)
  assert.deepEqual((await su.query(`SELECT has_function_privilege('cella_analytics', 'field.circled(text)', 'EXECUTE') AS may`)).rows, [{ may: true }])
  const values = fields.queries?.values as Query
  const shell = await reading(su, 53, '2026-10-24')
  try {
    const port = (actor: string) => scoped(shell.analytics, lanterne(reader, actor))
    const handoffs = async (actor: string) => {
      const alone = await port(actor).run({ from: { v: values.view }, fields: ['v.circle'], where: [{ field: 'v.ref', op: '=', value: `tasks/${task}` }] })
      const joined = await port(actor).run({ from: { t: 'task.tasks', v: values.view }, join: [['v.record', 't.id']], fields: ['t.id'], where: [{ field: 'v.name', op: '=', value: 'Moved hand-off' }] })
      return { alone: alone.rows.map((r) => r['v.circle']), joined: joined.rows.length }
    }
    assert.deepEqual(await handoffs(ines), { alone: ['web'], joined: 1 }, 'Inès reads the hand-off on Web\'s task')
    await move('brand')
    assert.deepEqual(await handoffs(sofia), { alone: ['brand'], joined: 1 }, 'Sofia, who reads Brand\'s tasks, reads it once the task is Brand\'s')
    assert.deepEqual(await handoffs(ines), { alone: [], joined: 0 }, 'Inès, who read it only in Web, no longer reads it')
    assert.deepEqual(await handoffs(nobody), { alone: [], joined: 0 }, `${nobody} reads it nowhere`)
  } finally {
    shell.stop()
    await move('web')
  }
})
