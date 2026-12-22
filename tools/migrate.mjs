// migrate: applies each node's SQL down the feat tree — a node's core
// (an app's core/sql/ or a feat's pg driver, server/drivers/pg/, the
// notary's, then its core feats' by name, core/feats/, which read no
// other and so take no order among themselves, then its core grafts',
// lowest order first), then its feats, recursively, then its grafts,
// lowest order first — each slice's SQL in its pg driver, each
// directory's NNN-*.sql files in order.
// Applied files are recorded by their stable id (`migrations.mjs`)
// with their hash in migration.applied. Until launch a migration is
// rewritten in place and every database rebuilt, so a database that
// applied a file since edited is refused before anything runs, with the
// words to reset it, never re-run. A database that recorded them by path
// is moved to ids on its first run. It connects to DATABASE_URL if set,
// otherwise by the PG* variables.
//
// `--slice <name>` applies one slice's part of the tree alone, for its
// slice tests: the app's core and the cores of the feats a slice nests in,
// then a feat's own tree, or a graft's feats, its lower-order grafts,
// found by name wherever they sit, and itself; a library of the app's core, `circle`, or
// a shell of its own, `mcp`, its core alone. A slice whose SQL reaches past what it may read fails to
// migrate here.
//
// Then the analytical contracts: each slice's `analytics.sql` in its pg
// driver, its
// views, is no migration and is applied whole after them, in tree order,
// whenever a migration ran or a contract changed. The views published
// before are dropped first, so a migration never meets one, and each view
// a contract makes is granted to `cella_analytics`, with USAGE on its
// schema and EXECUTE on each function of that schema its views call,
// which Postgres runs as the view's reader; the role reads nothing else.
// Each is then read as that role, and a view it cannot read, or a column
// of a type that is not plain, fails the run. The analytics port, a core feat, publishes one too,
// in its own schema: `analytics.head`, the log's head; and so do core's
// circles and people, in theirs.
//
// Before them, the jurisdiction record, from the one `cella registry`
// made from the build's `app.toml`, each slice's jurisdiction data, and
// the catalogue and the change flags, from each feat's `feat.toml`, and
// the installs held to the feats the build carries. And the follows of
// each plugin along a requirement edge, which the notary reads to let its
// effects follow the write they hook.
//
// Then every table a feat or a graft makes is read for the reading rule:
// a run that leaves one not under row-level security, enabled and forced,
// or with no policy the app role reads it by, fails (`circle.unsecured`).
//
// The run is one transaction, from the drop to the last read as the role:
// a migration or a contract that fails rolls it all back, so the database
// keeps the migrations it had and the views published before, and the
// role reads them as it did.
//
// `--app <app.toml>` migrates under another coop's `app.toml`, as a
// fixture coop names its own: its jurisdiction record and each slice's
// data for it are what `cella registry` makes of that file, read in place
// of the build's, and it is refused unless it installs the feats the
// build carries, so the tree's shell serves it, or where the registry
// would refuse its record or its data.

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { edited, idOf } from './migrations.mjs'
import { PG } from './slices.mjs'

// A slice's analytical contract, beside its migrations, and the role that
// reads the views it publishes.
const CONTRACT = 'analytics.sql'
const ROLE = 'cella_analytics'
// The column types a contract shares: what any client reads, never the
// notary's own types.
const PLAIN = new Set(['bigint', 'integer', 'smallint', 'numeric', 'text', 'boolean', 'date', 'timestamp with time zone', 'jsonb', 'text[]'])
// A contract's schema, from the slice whose pg driver holds it: its
// feat's name, its graft's with underscores, or the analytics port's own,
// `analytics`.
const schemaOf = (file) => basename(dirname(dirname(dirname(dirname(file))))).replaceAll('-', '_')

const repo = fileURLToPath(new URL('..', import.meta.url))
const isDir = (p) => existsSync(p) && statSync(p).isDirectory()
const sorted = (dir) => (isDir(dir) ? readdirSync(dir).sort() : [])
// A node: an app, apps/<app> with its manifest, an app.toml, and nothing
// else there, or a feat, a directory below it with a feat.toml.
const isNode = (dir) => existsSync(join(dir, dirname(dir) === join(repo, 'apps') ? 'app.toml' : 'feat.toml'))

// A graft reads the grafts that join fewer of its feats, so grafts migrate
// by order: those joining two feats first, then three, each order by name.
const order = (g) => g.split('-').length
const byOrder = (grafts) => grafts.sort((a, b) => order(a) - order(b) || a.localeCompare(b))

// A core feat's SQL calls the notary's and reads no other core feat's, so
// core's feats follow the notary by name, in no order of their own; core's
// grafts, which join its feats, run after every one, lowest order first.
// A feat's core is all of it, its SQL in its pg driver.
const core = (node) => {
  const feats = sorted(join(node, 'core', 'feats')).filter((f) => isDir(join(node, 'core', 'feats', f, PG)))
  return [
    join(node, 'core', 'sql'),
    join(node, PG),
    join(node, 'core', 'notary', 'sql'),
    ...feats.map((f) => join(node, 'core', 'feats', f, PG)),
    ...byOrder(sorted(join(node, 'core', 'grafts'))).map((g) => join(node, 'core', 'grafts', g, PG)),
  ]
}
const feats = (node) => sorted(join(node, 'feats')).map((f) => join(node, 'feats', f)).filter(isNode)
const grafts = (node) => byOrder(sorted(join(node, 'grafts')))

const tree = (node) => [
  ...core(node),
  ...feats(node).flatMap(tree),
  ...grafts(node).map((g) => join(node, 'grafts', g, PG)),
]

// Every node below a node, outermost first, and the nodes a node nests in
// below the app.
const below = (node) => feats(node).flatMap((f) => [f, ...below(f)])
const nest = (app, node) => below(app).filter((n) => node.startsWith(join(n, 'feats') + '/'))
// Every graft at a node or below, with the node that holds it.
const held = (node) => [...grafts(node).map((g) => ({ g, node })), ...feats(node).flatMap(held)]

// One slice's part of an app: the app's core and the cores of the feats
// the slice nests in, then the slice's own SQL and what it reads. Null when
// the app has no slice of that name.
const part = (app, name) => {
  if (!['feats', 'grafts', 'libs', 'shells'].includes(name) && (isDir(join(app, 'core', name)) || isDir(join(app, 'core', 'libs', name)) || isDir(join(app, 'core', 'feats', name)) || isDir(join(app, 'core', 'grafts', name)) || isDir(join(app, 'core', 'shells', name)))) {
    return core(app)
  }
  const feat = below(app).find((f) => basename(f) === name)
  if (feat) {
    return [...core(app), ...nest(app, feat).flatMap(core), ...tree(feat)]
  }
  const graft = held(app).find((x) => x.g === name)
  if (!graft) {
    return null
  }
  const joined = name.split('-').map((f) => below(app).find((n) => basename(n) === f))
  const lower = byOrder(held(app).map((x) => x.g).filter((g) => order(g) < joined.length && g.split('-').every((f) => name.split('-').includes(f))))
  return [...new Set([
    ...core(app),
    ...joined.flatMap((f) => [...nest(app, f).flatMap(core), ...tree(f)]),
    ...[...lower, name].map((g) => join(held(app).find((x) => x.g === g).node, 'grafts', g, PG)),
  ])]
}

const args = process.argv.slice(2)
const at = args.indexOf('--slice')
const slice = at >= 0 ? args[at + 1] : null
if (at >= 0 && !slice) {
  console.error('migrate: --slice takes a feat or graft name')
  process.exit(2)
}

const apps = sorted(join(repo, 'apps')).map((a) => join(repo, 'apps', a)).filter(isNode)
// The feats the build carries, which `cella registry` writes from `app.toml`.
const BUILT = 'core/feats/circle/built.json'
// Another coop's record and data, where `--app` names its `app.toml`.
const own = await (async () => {
  const at = args.indexOf('--app')
  if (at < 0) {
    return null
  }
  const path = args[at + 1]
  if (!path || !existsSync(path)) {
    console.error(`migrate: --app names no app.toml at ${path ?? '(none given)'}`)
    process.exit(2)
  }
  const { currencies, judged, jurisdictionData, parse, recordOf } = await import('./registry.mjs')
  const shown = relative(repo, path)
  const app = parse(readFileSync(path, 'utf8'))
  const node = apps.find((a) => existsSync(join(a, BUILT)))
  const built = node ? JSON.parse(readFileSync(join(node, BUILT), 'utf8')) : []
  const data = jurisdictionData(repo, app)
  const errors = [...judged(app.jurisdiction, shown, currencies(repo)), ...data.errors]
  if (JSON.stringify([...app.feats].sort()) !== JSON.stringify(built)) {
    errors.push(`${shown} installs other feats than the build carries, which its shell serves: name the build's, ${built.join(', ') || 'none'}`)
  }
  if (errors.length) {
    for (const e of errors) {
      console.error(`migrate: ${e}`)
    }
    process.exit(2)
  }
  return { record: JSON.parse(recordOf(app.jurisdiction)), data: data.data }
})()
const dirs = slice ? apps.map((a) => part(a, slice)).find(Boolean) : apps.flatMap(tree)
if (!dirs) {
  console.error(`migrate: no feat or graft ${slice}`)
  process.exit(2)
}
const files = dirs
  .filter(isDir)
  .flatMap((dir) => sorted(dir).filter((f) => /^\d{3}-.+\.sql$/.test(f)).map((f) => join(dir, f)))
const hashOf = (sql) => createHash('sha256').update(sql).digest('hex')
// A slice publishes one, in its pg driver, and so do core's feats: the
// analytics port, for the log's head, and core's circles and people.
const contracts = dirs
  .filter((dir) => /\/(feats|grafts)\/[^/]+\/server\/drivers\/pg$/.test(dir) && existsSync(join(dir, CONTRACT)))
  .map((dir) => join(dir, CONTRACT))

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
// Rolls the run back and fails it.
const fail = async (message) => {
  await db.query('ROLLBACK')
  console.error(`migrate: ${message}`)
  await db.end()
  process.exit(1)
}
await db.query('BEGIN')
await db.query(`
  CREATE SCHEMA IF NOT EXISTS migration;
  CREATE TABLE IF NOT EXISTS migration.applied (
    id text PRIMARY KEY,
    hash text NOT NULL,
    at timestamptz NOT NULL DEFAULT now()
  )`)
// A database that recorded its migrations by path moves to their ids.
const byPath = await db.query(`SELECT FROM information_schema.columns WHERE table_schema = 'migration' AND table_name = 'applied' AND column_name = 'path'`)
if (byPath.rowCount) {
  await db.query('ALTER TABLE migration.applied RENAME COLUMN path TO id')
  for (const { id } of (await db.query('SELECT id FROM migration.applied')).rows) {
    await db.query('UPDATE migration.applied SET id = $1 WHERE id = $2', [idOf(id), id])
  }
  console.log('migrate: the applied set moved from paths to ids')
}
await db.query('CREATE TABLE IF NOT EXISTS migration.contract (one boolean PRIMARY KEY DEFAULT true CHECK (one), hash text NOT NULL)')
const applied = new Map((await db.query('SELECT id, hash FROM migration.applied')).rows.map((r) => [r.id, r.hash]))
const refused = edited(applied, files.map((f) => ({ path: relative(repo, f), id: idOf(relative(repo, f)), hash: hashOf(readFileSync(f, 'utf8')) })), { whole: !slice })
if (refused.length) {
  await fail(refused.join('\nmigrate: '))
}

// What this run's contracts hash to, by id and text, and whether they are
// to be published again: after any migration, or when one changed.
const published = hashOf(contracts.map((f) => `${idOf(relative(repo, f))}\n${readFileSync(f, 'utf8')}`).join('\0'))
const recorded = (await db.query('SELECT hash FROM migration.contract')).rows[0]?.hash
const republish = files.some((f) => !applied.has(idOf(relative(repo, f)))) || recorded !== published
// Every view granted to the role.
const granted = async () => (await db.query(`
  SELECT format('%I.%I', n.nspname, c.relname) AS view
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'v' AND EXISTS (SELECT FROM aclexplode(c.relacl) a JOIN pg_roles r ON r.oid = a.grantee WHERE r.rolname = $1)
  ORDER BY 1`, [ROLE])).rows.map((r) => r.view)
if (republish) {
  const old = await granted()
  if (old.length) {
    // A contract's view may read another's, so they go together.
    await db.query(`DROP VIEW IF EXISTS ${old.join(', ')} CASCADE`)
  }
}

// The jurisdiction record, core's one row of the coop's jurisdiction, its
// base currency and its fiscal year: written from the record `cella
// registry` made from the build's `app.toml`, `[jurisdiction]`
// (`core/notary/jurisdiction.json`), so the database holds the
// jurisdiction its shell was built for. It is written once, in the run
// whose core migration makes its table, before any migration after it,
// since a feat's may read the base currency, and before any write could
// read it, since the table is not there for one until this run commits.
// A database keeps the record it was made with: a build naming another
// is refused, since a coop changes its jurisdiction by a rebuild,
// `cella db reset`, until it can carry its documents across.
let written = false
async function jurisdiction() {
  if (written || !(await db.query(`SELECT to_regclass('cella.jurisdiction') AS t`)).rows[0].t) {
    return
  }
  written = true
  const app = apps.find((a) => existsSync(join(a, 'core/notary/jurisdiction.json')))
  if (!app && !own) {
    await fail('no core/notary/jurisdiction.json: run `cella registry` to make it from app.toml')
  }
  const j = own ? own.record : JSON.parse(readFileSync(join(app, 'core/notary/jurisdiction.json'), 'utf8'))
  const fields = ['country', 'subdivision', 'locality', 'currency', 'fiscal_month', 'fiscal_day', 'rounding']
  const was = (await db.query(`SELECT ${fields.join(', ')} FROM cella.jurisdiction`)).rows[0]
  const text = (v) => (v === null || v === undefined ? null : String(v))
  if (was) {
    if (fields.some((k) => text(was[k]) !== text(j[k]))) {
      const shown = (r) => fields.map((k) => text(r[k])).filter(Boolean).join(' ')
      await fail(`this database holds another jurisdiction (${shown(was)}) than the build names (${shown(j)}): a coop changes its jurisdiction by a rebuild, \`cella db reset\``)
    }
    return
  }
  try {
    await db.query(
      `INSERT INTO cella.jurisdiction (${fields.join(', ')}) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      fields.map((k) => j[k]),
    )
  } catch (e) {
    await fail(`the jurisdiction record: ${e.message}`)
  }
}
let ran = 0
for (const file of files) {
  await jurisdiction()
  const path = relative(repo, file)
  const id = idOf(path)
  const sql = readFileSync(file, 'utf8')
  const hash = hashOf(sql)
  if (applied.has(id)) {
    continue
  }
  try {
    // A migration changes the schema and its registries, a superuser's
    // act, not a write: the notary's trigger lets its rows through.
    await db.query('SET LOCAL cella.unbound = on')
    await db.query(sql)
    await db.query('INSERT INTO migration.applied (id, hash) VALUES ($1, $2)', [id, hash])
  } catch (e) {
    await fail(`${path}: ${e.message}`)
  }
  console.log(`migrate: ${path}`)
  ran++
}
await jurisdiction()
// Each slice's jurisdiction data, from what `cella registry` made of the
// build's slices (`core/notary/jurisdiction-data.json`), written whole in
// every run, so the database holds the data of the build that last
// migrated it: a ceiling kept current reaches it by a migration, never by
// a write.
if ((await db.query(`SELECT to_regclass('cella.jurisdiction_data') AS t`)).rows[0].t) {
  const app = apps.find((a) => existsSync(join(a, 'core/notary/jurisdiction-data.json')))
  if (!app && !own) {
    await fail('no core/notary/jurisdiction-data.json: run `cella registry` to make it from app.toml')
  }
  const data = own ? own.data : JSON.parse(readFileSync(join(app, 'core/notary/jurisdiction-data.json'), 'utf8'))
  try {
    await db.query('DELETE FROM cella.jurisdiction_data')
    for (const [slice, held] of Object.entries(data)) {
      await db.query('INSERT INTO cella.jurisdiction_data (slice, data) VALUES ($1, $2)', [slice, held])
    }
  } catch (e) {
    await fail(`the jurisdiction data: ${e.message}`)
  }
}
// The catalogue, core circle's registry of the feats the build holds:
// each feat this run migrates, from its `feat.toml`, its `category`, the
// feats it `requires` and whether it is `builtin`, and the countries it
// keeps jurisdiction data for, a file each in its models' `jurisdictions/`,
// null where it keeps none, written whole, so a feat the build no longer
// holds leaves it and one unchanged is not written again.
if ((await db.query(`SELECT to_regclass('circle.catalogue') AS t`)).rows[0].t) {
  const { countriesOf, modelsAt } = await import('./registry.mjs')
  const field = (toml, key) => toml.match(new RegExp(`^${key}\\s*=\\s*"?([^"\\n]*)"?\\s*$`, 'm'))?.[1]
  const catalogue = dirs
    .map((dir) => dir.match(/^(.*\/feats\/([^/]+))\/server\/drivers\/pg$/))
    .filter((m) => m && existsSync(join(m[1], 'feat.toml')))
    .map((m) => {
      const toml = readFileSync(join(m[1], 'feat.toml'), 'utf8')
      const requires = toml.match(/^requires\s*=\s*\[([^\]]*)\]/m)?.[1] ?? ''
      return {
        feat: m[2],
        category: field(toml, 'category'),
        requires: [...requires.matchAll(/"([^"]*)"/g)].map((r) => r[1]).sort(),
        builtin: field(toml, 'builtin') === 'true',
        countries: countriesOf(modelsAt(m[1])),
      }
    })
  const lacking = catalogue.find((c) => !c.category)
  if (lacking) {
    await fail(`apps/…/feats/${lacking.feat}/feat.toml gives no category: give it one`)
  }
  try {
    await db.query('SET LOCAL cella.unbound = on')
    await db.query(`DELETE FROM circle.catalogue WHERE feat <> ALL ($1)`, [catalogue.map((c) => c.feat)])
    for (const c of catalogue) {
      await db.query(
        `INSERT INTO circle.catalogue (feat, category, requires, builtin, countries) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (feat) DO UPDATE SET category = EXCLUDED.category, requires = EXCLUDED.requires, builtin = EXCLUDED.builtin,
           countries = EXCLUDED.countries
         WHERE (circle.catalogue.category, circle.catalogue.requires, circle.catalogue.builtin, circle.catalogue.countries)
           IS DISTINCT FROM (EXCLUDED.category, EXCLUDED.requires, EXCLUDED.builtin, EXCLUDED.countries)`,
        [c.feat, c.category, c.requires, c.builtin, c.countries],
      )
    }
  } catch (e) {
    await fail(`the catalogue: ${e.message}`)
  }
}
// The change flags the build's feats declare, each feat's `flags` in its
// `feat.toml` (architecture.md, "Flags"): a row each in `cella.flag`, off
// where it is new, its setting kept where the scope has one, and a flag
// no feat this run migrates declares any longer dropped with its
// setting, so the change that made it whole takes it out of every scope.
if ((await db.query(`SELECT to_regclass('cella.flag') AS t`)).rows[0].t) {
  const declared = dirs
    .map((dir) => dir.match(/^(.*\/feats\/([^/]+))\/server\/drivers\/pg$/))
    .filter((m) => m && existsSync(join(m[1], 'feat.toml')))
    .flatMap((m) => {
      const list = readFileSync(join(m[1], 'feat.toml'), 'utf8').match(/^flags\s*=\s*\[([^\]]*)\]/m)?.[1] ?? ''
      return [...list.matchAll(/"([^"]*)"/g)].map((f) => ({ feat: m[2], name: f[1] }))
    })
  try {
    await db.query(
      `DELETE FROM cella.flag f WHERE NOT EXISTS (SELECT FROM unnest($1::text[], $2::text[]) d(feat, name) WHERE d.feat = f.feat AND d.name = f.name)`,
      [declared.map((d) => d.feat), declared.map((d) => d.name)],
    )
    for (const d of declared) {
      await db.query('INSERT INTO cella.flag (feat, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [d.feat, d.name])
    }
  } catch (e) {
    await fail(`the change flags: ${e.message}`)
  }
}
// The installs the build carries: every feat the database installed by
// motion, `circle.installed_feat`, is one of the feats the build's
// `app.toml` names, as `cella registry` wrote them
// (`core/feats/circle/built.json`), so a coop is served only by a build
// carrying every feat it installed; a database that installed one the
// build lacks is refused, naming each. A feat the build carries and the
// database has not installed is available.
if ((await db.query(`SELECT to_regclass('circle.installed_feat') AS t`)).rows[0].t) {
  const app = apps.find((a) => existsSync(join(a, BUILT)))
  if (!app) {
    await fail(`no ${BUILT}: run \`cella registry\` to make it from app.toml`)
  }
  const built = JSON.parse(readFileSync(join(app, BUILT), 'utf8'))
  const lacking = (await db.query('SELECT feat FROM circle.installed_feat WHERE feat <> ALL ($1) ORDER BY feat', [built])).rows.map((r) => r.feat)
  if (lacking.length) {
    const named = lacking.length > 1 ? `${lacking.slice(0, -1).join(', ')} and ${lacking.at(-1)}` : lacking[0]
    await fail(`this database installed ${named}, which the build does not carry: build it from an app.toml naming ${lacking.length > 1 ? 'them' : 'it'}, \`cella registry\``)
  }
}
// The feats the log holds entries of: each op names its slice first, a
// graft's every feat it joins, and each but core's is one the build
// carries, installed, builtin or retired alike, so a feat with entries
// in the log is never left out of the build, only retired, and its log
// still replays; a database whose log holds one the build lacks is
// refused, naming each and how many entries name it.
if ((await db.query(`SELECT to_regclass('cella.log') AS t`)).rows[0].t) {
  const app = apps.find((a) => existsSync(join(a, BUILT)))
  if (!app) {
    await fail(`no ${BUILT}: run \`cella registry\` to make it from app.toml`)
  }
  const built = JSON.parse(readFileSync(join(app, BUILT), 'utf8'))
  const cores = sorted(join(app, 'core/feats')).filter((f) => isDir(join(app, 'core/feats', f)))
  const lacking = (await db.query(`
    SELECT f.feat, count(*)::int AS n
    FROM cella.log l CROSS JOIN LATERAL string_to_table(split_part(l.op, ':', 1), '-') f(feat)
    WHERE f.feat <> ALL ($1) AND f.feat <> ALL ($2)
    GROUP BY f.feat ORDER BY f.feat`, [built, cores])).rows
  if (lacking.length) {
    const each = lacking.map((r) => `${r.feat} (${r.n} ${r.n > 1 ? 'entries' : 'entry'})`)
    const named = each.length > 1 ? `${each.slice(0, -1).join(', ')} and ${each.at(-1)}` : each[0]
    await fail(`this database's log holds entries of ${named}, which the build does not carry: a feat with entries in the log is only retired, never left out; build it from an app.toml naming ${lacking.length > 1 ? 'them' : 'it'}, \`cella registry\``)
  }
}
if (republish) {
  try {
    await publish()
  } catch (e) {
    await fail(e.message)
  }
}
// The follows of each plugin along a requirement edge whose owner and host
// the build carries: its effects run in the transaction of the write they
// hook, each an effect citing it, so the notary lets each of the owner's
// public ops follow each of the host's, a `cella.follows` row owned by the
// plugin, which holds no SQL of its own to register it; a carried call of
// an owner's write that is not public fails in the shell, never reaching
// the notary without its row. A row a plugin of
// the tree registered that it no longer needs goes; that the write stands
// only with its effect is the shell's (architecture.md, "When a plugin
// acts").
if ((await db.query(`SELECT to_regclass('cella.follows') AS t`)).rows[0].t && !slice) {
  const app = apps.find((a) => existsSync(join(a, BUILT)))
  const built = app ? new Set(JSON.parse(readFileSync(join(app, BUILT), 'utf8'))) : new Set()
  const { follows: rows, read } = await import('./registry.mjs')
  const tree = read(repo)
  const file = join(repo, 'apps/org/public.json')
  const ops = existsSync(file) ? Object.keys(JSON.parse(readFileSync(file, 'utf8'))) : []
  const follows = rows(tree, tree.plugins.filter((p) => p.split('-').length === 2 && p.split('-').every((f) => built.has(f))), ops)
  try {
    await db.query(
      `DELETE FROM cella.follows f WHERE f.owner = ANY ($1) AND NOT EXISTS (SELECT FROM jsonb_to_recordset($2) k(cause text, op text, plugin text) WHERE (k.cause, k.op, k.plugin) = (f.cause, f.op, f.owner))`,
      [tree.plugins, JSON.stringify(follows)],
    )
    for (const f of follows) {
      await db.query('SELECT cella.lets_follow($1, $2, $3)', [f.cause, f.op, f.plugin])
    }
  } catch (e) {
    await fail(`the plugins' follows: ${e.message}`)
  }
}
// Every table a feat or a graft makes is under row-level security,
// forced, with a policy the app role reads it by, as core's circles make
// it: a run that leaves one escaping fails.
if ((await db.query(`SELECT to_regprocedure('circle.unsecured()') AS f`)).rows[0].f) {
  const unsecured = (await db.query('SELECT circle.unsecured() AS t')).rows.map((r) => r.t)
  if (unsecured.length) {
    await fail(unsecured.join('\nmigrate: '))
  }
}
try {
  await db.query('COMMIT')
} catch (e) {
  await fail(e.message)
}
await db.end()
console.log(`migrate: ${ran} applied, ${files.length - ran} already in ${db.database}${slice ? `, slice ${slice}` : ''}`)

// Applies every contract, grants each view it makes, and reads each as
// the role, as the analytics shell will.
async function publish() {
  const made = async (schema) => (await db.query(`
    SELECT format('%I.%I', n.nspname, c.relname) AS view
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'v' AND n.nspname = $1`, [schema])).rows.map((r) => r.view)
  for (const file of contracts) {
    const schema = schemaOf(file)
    const had = new Set(await made(schema))
    try {
      await db.query(readFileSync(file, 'utf8'))
    } catch (e) {
      throw new Error(`${relative(repo, file)}: ${e.message}`)
    }
    const views = (await made(schema)).filter((v) => !had.has(v))
    if (views.length) {
      await db.query(`GRANT USAGE ON SCHEMA ${schema} TO ${ROLE}`)
      await db.query(`GRANT SELECT ON ${views.join(', ')} TO ${ROLE}`)
      // Postgres runs a function a view calls as whoever reads the view,
      // so the role may call each function of the contract's own schema
      // its views call, as field's view calls `field.circled`, and no
      // other.
      const called = (await db.query(`
        SELECT DISTINCT p.oid::regprocedure::text AS fn
        FROM pg_rewrite r
        JOIN pg_depend d ON d.classid = 'pg_rewrite'::regclass AND d.objid = r.oid AND d.refclassid = 'pg_proc'::regclass
        JOIN pg_proc p ON p.oid = d.refobjid
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE r.ev_class = ANY($1::regclass[]) AND n.nspname = $2
        ORDER BY 1`, [views, schema])).rows.map((r) => r.fn)
      if (called.length) {
        await db.query(`GRANT EXECUTE ON FUNCTION ${called.join(', ')} TO ${ROLE}`)
      }
    }
  }
  const views = await granted()
  await db.query(`SET LOCAL ROLE ${ROLE}`)
  for (const view of views) {
    try {
      await db.query(`SELECT count(*) FROM (SELECT * FROM ${view}) v`)
    } catch (e) {
      throw new Error(`${view}: ${ROLE} cannot read it: ${e.message}`)
    }
  }
  await db.query('RESET ROLE')
  const typed = await db.query(`
    SELECT format('%I.%I', n.nspname, c.relname) AS view, a.attname AS col, format_type(a.atttypid, NULL) AS type
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE format('%I.%I', n.nspname, c.relname) = ANY($1) AND a.attnum > 0 AND NOT a.attisdropped
    ORDER BY 1, a.attnum`, [views])
  const odd = typed.rows.find((t) => !PLAIN.has(t.type))
  if (odd) {
    throw new Error(`${odd.view}.${odd.col} is ${odd.type}: a contract shares plain types (${[...PLAIN].join(', ')}); unwrap an amount with cella.minor`)
  }
  await db.query('DELETE FROM migration.contract')
  await db.query('INSERT INTO migration.contract (hash) VALUES ($1)', [published])
  if (contracts.length) {
    console.log(`migrate: ${contracts.length} analytical contracts, ${views.length} views granted to ${ROLE}`)
  }
}
