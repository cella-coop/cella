// SQL boundaries: parses every sql/*.sql on the feat tree with libpg_query,
// Postgres's own parser, and refuses any reference the tree does not allow.
//
//   SQL in            may reference
//   a node's core     cella.*; the notary's vault; the catalog; a core
//                     feat's own schema, named for it, in its SQL
//                     (analytics, the port's; policy, the register's;
//                     circle, the circles'), and never another core
//                     feat's, whatever its package depends on; a core
//                     graft's own schema, named for it (circle_policy),
//                     and those of the core feats it joins, never one it
//                     does not join
//   a feat            its own schema; those of the feats it nests in;
//                     cella.*; core's circles; core's people; the policy
//                     register; the grafts of its ancestors' cores; the
//                     catalog
//   a graft           its own schema; the schemas of the feats it joins and
//                     of the feats they nest in; the schemas of the grafts
//                     that join a proper subset of its feats, found by name
//                     wherever they sit; cella.*; core's circles; core's people; the
//                     policy register; the grafts of its node's and its
//                     ancestors' cores; the catalog
//
// A slice reads the policy register's policies and values, never their
// wording, policy.wording: a guard reads a policy's values from its own
// columns, copied there at adoption, and never parses the sentence.
// It reads a setting by circle.setting_of, never circle.setting_value,
// which core circle and its core grafts alone read.
//
// A core library's SQL keeps the own-schema, clock and wording rules below
// as a slice's does, and writes and triggers on no table outside its own
// schema, as a slice's, nor in cella.* but to register; the notary's SQL
// alone is exempt (`privileged`). A core graft, in its core's grafts/,
// keeps them in its own schema too, and puts the core feats it joins
// under the circles' row-level policies, which those feats, knowing no
// circle, cannot (`secures`): it enables and forces row-level security on
// their tables and makes and alters policies on them, and binds a
// table's `circle` to its owning circle, a foreign key into circle.circle
// and the assembly by default, as `circle-person` binds the people's, and
// nothing else outside its own schema. No SQL drops
// the cella extension, the notary's own neither: it changes by its upgrade.
//
// Beyond the references, a feat's or a graft's SQL:
//   - creates, alters, renames, moves, gives away, comments on, drops,
//     indexes and grants only in its own schema, by every form of DDL,
//     and holds no statement of a form this check does not read (`KNOWN`);
//   - holds no foreign key out of its own schema, but its owning circle's
//     into core's circle table, a grantee's into core's grantees and a
//     person's into core's people, person.person;
//   - names its owning circle in every table, `circle`, text, never null,
//     a foreign key into circle.circle, unless the table is a registry
//     its migrations fill, commented 'registry: why' (`unowned`), or a
//     graft's link table;
//   - a graft's, makes each table a link table, a record of its own,
//     commented 'record: why', or a registry; a link table declares its
//     ends, commented 'link: <column> = <schema>.<table>.<key>, …', each
//     a column of its row and a table of a feat it joins, names no
//     circle, keeps no copy of one in a column keyed into circle.circle
//     and carries no reading policy of its own, since core's
//     circles make its policy `ends` (`links`);
//   - writes cella.* only to register, under its own name: its guards, on
//     ops of its own feat, of the feats it joins, of the lower-order
//     grafts it builds on or of core's circles (cella.guard), as literal
//     rows, a query the motion feat's alone, so cella check public reads
//     every guard; the power
//     each of its own ops needs (cella.power), which feat-check compares
//     with its commands.ts; a feat only, the keyring (cella.keyring); core's
//     circles only, the importer (cella.importer), which names an import
//     key's batch mandate; the
//     powers that read the rows of its own feat or of the feats it joins
//     (cella.reading); the authority that says who holds a power
//     (cella.authority); and, a graft only, the functions that open the
//     rows of the feats it joins to more readers (cella.reach); and,
//     by a call of literals, the fold of each action that writes its
//     schema, a function in it (cella.lets_fold);
//   - never sets search_path but on a function, to the catalog;
//   - never reads the clock or randomness, since guards read
//     cella.verdict_date(), and has no DO block, which this check cannot
//     see into;
//   - never reads the role a session runs as, current_user and the rest,
//     but reads whom it reads for by cella.reader(); core's circles alone
//     read it, beside the notary;
//   - writes and triggers on no table outside its own schema and cella.*:
//     each such write or trigger its migrations leave standing is
//     collected (`found.foreign`) and refused (writes.mjs).
//   - grants nothing to cella_analytics, which `cella migrate` grants
//     only the views the slices publish.
//   - a graft's, reads a feat it joins only through the queries the feat
//     declares, and in a guard it registers through the feat's guard
//     query, a view commented 'guard query: …' granted to cella_guards
//     alone, which it must be, with no exception (`joined`); and so in
//     the SQL its server TypeScript sends (`driven`).
//   - never disables nor unforces row-level security, which core's
//     circles put every table under as it is made; reads a table that
//     drops core's policy `circle` by a policy of its own; and makes no
//     policy that reads but by a known pattern (`pattern`), or one
//     opening rows to every reader commented 'shared: why' (`unread`);
//   - makes no SECURITY DEFINER function returning rows that is not
//     declared, 'audience: shared by <columns>: why' or 'audience: keyed
//     by <argument>: why', and keeps a declared one to the shared-total
//     rules: it sums, or filters its rows by its reader's test, or a keyed
//     one compares a column of its rows with its argument's digest
//     (`definers`);
//   - makes no SECURITY DEFINER function declared 'audience: …', in a
//     slice or a node's core, that any login may call: it revokes EXECUTE
//     from PUBLIC and grants it to cella_app, and to cella_guards where a
//     registered guard calls it as that role (`executes`);
//   - makes no view that reads as its owner, beside its contract, unless
//     it is declared 'audience: shared by <columns>: why' or 'audience:
//     shared: why' and keeps it: it sums by exactly the columns it names
//     and none that says whose a row is, or filters its rows by its
//     reader's test; every other view is security_invoker (`unshared`),
//     and so is every query, a view commented 'query: <what it reads>',
//     whatever else it says (architecture/package.md, "Queries in SQL").
//     A node's core keeps the same rule on the views its migrations make,
//     since the app role reads them as it reads a slice's.
//   What a declared share shows, a view's or a function's, is read through
//   a `*`, a WITH query and a subquery in its FROM, down to their tables
//   (`lineage`).
// A slice's analytical contract, its sql/analytics.sql, holds only views
// in its own schema and comments on them. A view reads as its owner, never
// security_invoker, so the role needs no grant on a table, and it shares:
//   - a column registered in cella.personal only where the view's column
//     is commented 'personal: why';
//   - from a table under row-level security, or a view over one, only
//     sums: the view aggregates at its top level and groups by no column
//     a policy compares with cella.reader(), but where that column is
//     shown and commented personal.
// Each view declares its audience in its comment:
//   - 'audience: scoped by <circle>[ and <whose>]': one row per record,
//     never a sum, its circle column a record's owning circle, and the
//     column that says whose a row is named where it is shown; core
//     field's alone adds 'as read by <feat>', its rows hung on other
//     feats' records, each read by the feat keeping its record, which
//     plugged its kind's socket (`cella.plug.owner`), so it shows the
//     rows of its own secured tables, each kept by the port;
//   - 'audience: shared[ by <columns>]': sums grouped by exactly the
//     columns it names, at its top level or in a view it shows the rows
//     of, or the rows of tables no circle owns. It shows no row of a
//     record a circle owns;
//   - 'audience: contributions to <view>, read by <feat>; floor <n>
//     contributors, largest <p>%, two <q>%[; drawing on <view>, …]': each person's
//     part of each cell of a shared view of the same contract, summed by
//     the columns it is shared by, person, commented personal, and
//     circle, with a column of each measure the view sums, by its name,
//     which only the port reads.
// A view any slice makes over a secured table is secured in turn, and one
// over a table that names its owning circle is owned in turn. What a
// view reads through a function runs as the role, and is caught when
// cella migrate reads each view as it, or by review.
// Each view of a contract, but a contributions view and the port's head,
// is declared by its slice as a published query, `{ view: '<schema>.<view>',
// published: true, … }` in its `ts/src/api/` (`undeclared`).
// No core publishes a contract but the analytics port, org's core library
// `analytics`, whose views stay in its schema: the log's head; and core's
// circles, `circle`, people, `person`, and fields, `field`, whose views
// stay in theirs.
// PL/pgSQL bodies are parsed statement by statement; LANGUAGE sql bodies,
// atomic or quoted, are parsed whole.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deserialize, serialize } from 'node:v8'
import { home } from './layers.mjs'
import { besideSql, PG, slices, sqlOf } from './slices.mjs'
import { childrenOf, entries, files, isFolder, isNode, kept, named as namedIn, tree, under } from './repo.mjs'
import { literals } from './writes.mjs'
import { block, lib, plpgsql, strings, walk } from './sql.mjs'

const catalog = new Set(['pg_catalog', 'pg_temp', 'information_schema'])
const clock = new Set([
  'now', 'clock_timestamp', 'statement_timestamp', 'transaction_timestamp', 'timeofday',
  'random', 'random_normal', 'setseed', 'gen_random_uuid', 'uuidv4', 'uuidv7',
])
const regtypes = new Set(['regclass', 'regproc', 'regprocedure', 'regtype', 'regnamespace', 'regoper', 'regoperator'])

const schemaOf = (name) => name.replaceAll('-', '_')

// Every SQL directory on the tree and whose it is: each slice's pg driver,
// an app's core/sql/ and its libraries', the notary's. A feat carries the
// feats it nests in, outermost first; a graft, every graft of its app, of
// which it reads those its name holds the feats of, and, by feat, the feats
// each nests in.
export function owners(repo, apps) {
  const out = []
  const list = (dir) => entries(repo, dir)
  // An app's core SQL is the core's; a feat's SQL, in its pg driver, is the
  // feat's own.
  // `cored`, the schemas of the grafts of the cores on the way down.
  // Every graft at a node or below, by name.
  const under = (n) => [...list(join(n, 'grafts')), ...list(join(n, 'feats')).flatMap((f) => under(join(n, 'feats', f)))]
  const visit = (node, feat, lineage, nests, cored, all) => {
    const core = join(node, 'core')
    const joins = list(join(core, 'grafts')).filter((g) => sqlOf(join(core, 'grafts', g), repo))
    cored = [...cored, ...joins.map(schemaOf)]
    const owner = feat ? { kind: 'feat', node: dirname(dirname(node)), name: feat, lineage, cored } : { kind: 'core', node }
    if (!feat && isFolder(repo, join(core, 'sql'))) {
      out.push({ dir: join(core, 'sql'), ...owner })
    }
    if (feat && sqlOf(node, repo)) {
      out.push({ dir: sqlOf(node, repo), ...owner })
    }
    // Its libraries' SQL, the notary's, then its feats', each in its pg
    // driver, `core/feats/<feat>/server/drivers/pg`.
    for (const lib of feat ? [] : entries(repo, core)) {
      if (isFolder(repo, join(core, lib, 'sql'))) {
        out.push({ dir: join(core, lib, 'sql'), ...owner, lib, peers: lib === NOTARY ? [] : peers(repo, core).filter((f) => f !== lib) })
      }
    }
    for (const lib of peers(repo, core)) {
      out.push({ dir: join(core, 'feats', lib, PG), ...owner, ...(feat ? {} : { lib, peers: peers(repo, core).filter((f) => f !== lib) }) })
    }
    for (const g of feat ? [] : joins) {
      out.push({ dir: join(core, 'grafts', g, PG), kind: 'core', node, lib: g, peers: peers(repo, core).filter((f) => !g.split('-').includes(f)), joins: g.split('-') })
    }
    const inner = feat ? [...lineage, feat] : []
    for (const f of list(join(node, 'feats'))) {
      nests.set(f, inner)
      visit(join(node, 'feats', f), f, inner, nests, cored, all)
    }
    for (const g of list(join(node, 'grafts'))) {
      if (sqlOf(join(node, 'grafts', g), repo)) {
        out.push({ dir: join(node, 'grafts', g, PG), kind: 'graft', node, name: g, grafts: all, nests, cored })
      }
    }
  }
  apps.forEach((app) => visit(app, null, [], new Map(), [], under(app)))
  return out
}

// A core's feats, by name: each in its `feats/` with SQL of its own, in
// its pg driver. None
// reads another; a core graft joins them.
function peers(repo, core) {
  return entries(repo, join(core, 'feats')).filter((d) => sqlOf(join(core, 'feats', d), repo))
}

// The ops of the core grafts on the way down, by the name their ops carry
// (`circle-person:support:grant`): a feat or a graft guards them, as it
// guards core's circles', since every slice builds on its cores.
const cores = (o) => (o.cored ?? []).map((s) => s.replaceAll('_', '-'))

// The schemas an owner's SQL may reference, and its own.
function scope(o) {
  if (o.kind === 'core' && o.joins) {
    // A core graft's own schema is named for it; it reads the core feats it
    // joins, and secures those the circles do not own.
    const secures = new Set(o.joins.includes(CIRCLES) ? o.joins.filter((j) => j !== CIRCLES).map(schemaOf) : [])
    return { own: schemaOf(o.lib), secures, peers: new Set(o.peers.map(schemaOf)), allowed: new Set(['cella', ...catalog, schemaOf(o.lib), ...o.joins.map(schemaOf)]), feats: [], ops: [] }
  }
  if (o.kind === 'core') {
    // A core library's own schema is named for it; it reads no other core
    // feat's.
    return { own: o.lib ? schemaOf(o.lib) : null, peers: new Set((o.peers ?? []).map(schemaOf)), allowed: new Set(['cella', 'vault', ...catalog, ...(o.lib ? [o.lib] : [])]), feats: [], ops: [] }
  }
  if (o.kind === 'feat') {
    return { own: o.name, allowed: new Set([o.name, ...o.lineage, 'cella', CIRCLES, PEOPLE, BLOBS, FIELDS, REGISTER, ...(o.cored ?? []), ...catalog]), feats: [o.name], ops: [o.name, CIRCLES, ...cores(o)] }
  }
  const feats = o.name.split('-')
  const outer = feats.flatMap((f) => o.nests.get(f) ?? [])
  const lower = o.grafts.filter((g) => {
    const parts = g.split('-')
    return parts.length < feats.length && parts.every((p) => feats.includes(p))
  })
  return { own: schemaOf(o.name), allowed: new Set([schemaOf(o.name), ...feats, ...outer, ...lower.map(schemaOf), 'cella', CIRCLES, PEOPLE, BLOBS, FIELDS, REGISTER, ...(o.cored ?? []), ...catalog]), feats, ops: [o.name, ...feats, ...lower, CIRCLES, ...cores(o)] }
}

// The notary, the `cella` extension in org's core: the layer under every
// slice that writes the log, whose SQL makes cella.* and the vault and
// reads the clock to stamp what it notarises. Its SQL alone is exempt
// from the own-schema, clock and wording refusals; a core library's other
// SQL, as a feat's, creates and grants only in its own schema, named for
// it, and never reads the clock nor a policy's wording.
const NOTARY = 'notary'
const privileged = (o) => o.kind === 'core' && o.lib === NOTARY

// Core's circles, org's core library `circle`: the circles, roles,
// tenures, seats and mandates, which every feat and graft builds on and
// whose ops each may guard, as groups are in standard RBAC. Beside the
// notary, their SQL alone reads the role a session runs as.
const CIRCLES = 'circle'
const circles = (o) => o.kind === 'core' && !o.joins && o.lib === CIRCLES

// The policy register, org's core library `policy`, which every slice
// reads: its policies and their values, never their wording.
const REGISTER = 'policy'

// Core's people, org's core feat `person`: everyone the org knows,
// and their devices, which every feat and graft may name, as
// a comment's author or a task's assignee, as it names a circle.
const PEOPLE = 'person'

// Core's blobs, org's core feat `blob`: the bytes every feat stores and
// every record's attachments, which every feat and graft may reference,
// as it references the people: a guard calls `blob.stored`, a query
// `blob.held`; only blob's own code writes its tables.
const BLOBS = 'blob'

// Core's fields, org's core feat `field`: every record's custom fields,
// which every feat and graft may reference, as it references the blobs: a
// guard calls `field.unfit`, a fold `field.fold_filling`; only field's
// own code writes its tables.
const FIELDS = 'field'

// One parsed tree's references and the statements that need more than a
// reference check.
function inspect(tree, o, s, known, fail, found) {
  const ref = (schema, what) => {
    if (s.peers?.has(schema)) {
      fail(o.joins
        ? `${what}: core ${o.lib} joins no ${schema}; a core graft names only the core feats it joins`
        : `${what}: core ${o.lib} names no other core feat's schema, ${schema}; a core graft joins core feats (architecture/feats.md, "Core grafts")`)
    } else if (schema && !s.allowed.has(schema)) {
      fail(`${what}: ${schema} is outside ${[...s.allowed].filter((x) => !catalog.has(x)).join(', ')}`)
    }
  }
  // `secure`: the statement only puts a table under row-level policies,
  // as a core graft may on the core feats it joins.
  const owned = (schema, what, secure = false) => {
    if (!privileged(o) && schema !== s.own && !(secure && s.secures?.has(schema))) {
      fail(`${what}: ${o.kind} ${o.name ?? o.lib} creates and grants only in its own schema, ${s.own}`)
    }
  }
  const named = (rv) => (rv.schemaname ? `${rv.schemaname}.${rv.relname}` : rv.relname)
  walk(tree, (key, n) => {
    if (n.relname !== undefined) {
      ref(n.schemaname, `reads ${named(n)}`)
      // A core graft securing the register names its wording's table as
      // it puts it under row-level policies, which reads nothing.
      const securing = (key === 'table' || key === 'relation') && s.secures?.has(REGISTER)
      if (n.schemaname === REGISTER && n.relname === 'wording' && !privileged(o) && s.own !== REGISTER && !securing) {
        fail(`reads ${named(n)}: a guard reads a policy's values from its own columns, never its wording`)
      }
      // A setting is read by `circle.setting_of`, never by its rows, which
      // core circle and its core grafts alone read.
      if (n.schemaname === CIRCLES && n.relname === 'setting_value' && !privileged(o) && s.own !== CIRCLES && !o.joins?.includes(CIRCLES)) {
        fail(`reads ${named(n)}: a slice reads a setting by circle.setting_of, never its values' rows`)
      }
    }
    if (key === 'funcname' || key === 'objname') {
      return
    }
    for (const field of ['funcname', 'objname']) {
      const parts = strings(n[field])
      if (parts.length > 1) {
        ref(parts[0], `names ${parts.join('.')}`)
      }
    }
    if (n.names && n.typemod !== undefined) {
      const parts = strings(n.names)
      if (parts.length > 1) {
        ref(parts[0], `uses the type ${parts.join('.')}`)
      }
    }
    if (n.A_Expr?.name) {
      const parts = strings(n.A_Expr.name)
      if (parts.length > 1) {
        ref(parts[0], `uses the operator ${parts.join('.')}`)
      }
    }
    // A function, table or sequence named in a string: 'x.y(jsonb)'.
    const text = n.A_Const?.sval?.sval
    const m = text?.match(/^([a-z_][a-z0-9_]*)\.[a-z_][a-z0-9_]*(\(.*\))?$/)
    if (m && known.has(m[1])) {
      ref(m[1], `names ${text}`)
    }
    if (n.FuncCall && !privileged(o)) {
      const f = strings(n.FuncCall.funcname)
      if ((f.length === 1 || f[0] === 'pg_catalog') && clock.has(f.at(-1))) {
        fail(`calls ${f.join('.')}(): guards read cella.verdict_date(), never the clock or randomness`)
      }
    }
    if (n.SelectStmt) {
      found.unnested = unnested(n.SelectStmt)
    }
    if (n.FuncCall) {
      registersBy(n.FuncCall, o, fail, found)
    }
    // current_date, localtimestamp and the rest are the clock; current_user,
    // session_user and the rest the role, which no slice and no other core
    // library reads, and core's circles alone, beside the notary, read to
    // let a superuser's session past row-level security (circle.whole).
    const svf = n.SQLValueFunction?.op.replace('SVFOP_', '').toLowerCase()
    if (svf && /^(current_(date|time|timestamp)|local(time|timestamp))/.test(svf)) {
      if (!privileged(o)) {
        fail(`reads ${svf}: guards read cella.verdict_date(), never the clock`)
      }
    } else if (svf && !privileged(o) && !circles(o)) {
      fail(`reads ${svf}: only core's circles read the role; a slice reads whom it reads for by cella.reader()`)
    }
    if (n.TypeCast && regtypes.has(strings(n.TypeCast.typeName?.names).at(-1))) {
      const name = n.TypeCast.arg?.A_Const?.sval?.sval ?? ''
      const parts = name.split('(')[0].split('.')
      if (parts.length > 1) {
        ref(parts[0], `names ${name}`)
      }
    }
  })
  for (const { stmt } of tree.stmts ?? []) {
    const [type, body] = Object.entries(stmt)[0]
    statement(type, body, o, s, fail, owned, named, found)
  }
}

const registries = new Set(['guard', 'power', 'keyring', 'importer', 'personal', 'reading', 'reach', 'authority'])

// A column whose name and type suggest personal data: a person's name,
// contact details, address, bank details, birth, pay, notes or a
// receipt's text, held as text, JSON or an amount. Each must be declared,
// registered in `cella.personal` or commented `not personal: …`.
const suspect = /^(name|full_name|first_name|last_name|email|phone|mobile|iban|bic|address|street|city|postal_code|birth\w*|salary|gross|net|note|notes|receipt)$/
const typed = new Set(['text', 'varchar', 'jsonb', 'json', 'amount', 'numeric'])

// Each column a statement creates, by its schema, table, name and type;
// and each CHECK that lists a column's values, `<column> IN ('a', …)`, on
// the column or the table, with its line, which states.mjs holds equal to
// the lifecycle its slice declares.
function columns(rel, defs, path, found) {
  for (const d of defs ?? []) {
    const c = d.ColumnDef
    if (c) {
      found.columns.push({ key: `${rel.schemaname}.${rel.relname}.${c.colname}`, type: strings(c.typeName?.names).at(-1), path })
    }
    for (const k of [...(c?.constraints ?? []), ...(d.Constraint ? [d] : [])].map((x) => x.Constraint)) {
      const listed = k?.contype === 'CONSTR_CHECK' ? listing(k.raw_expr) : undefined
      if (listed && (!c || listed.column === c.colname)) {
        const line = found.text ? Buffer.from(found.text).subarray(0, k.location ?? 0).toString().split('\n').length : 0
        ;(found.listed ??= []).push({ key: `${rel.schemaname}.${rel.relname}.${listed.column}`, values: listed.values, path, line })
      }
    }
  }
}

// Each table's money, core's among them: its `cella.amount` columns with
// their lines, whether it carries `currency char(3) NOT NULL`, and the tables its foreign
// keys reach, by a column, a table constraint or an ALTER TABLE.
function priced(rel, defs, path, found) {
  const key = `${rel.schemaname}.${rel.relname}`
  const t = (found.money ??= new Map()).get(key) ?? { currency: false, refs: new Set(), amounts: [] }
  found.money.set(key, t)
  const line = (at) => (found.text ? Buffer.from(found.text).subarray(0, at ?? 0).toString().split('\n').length : 0)
  const into = (k) => k?.contype === 'CONSTR_FOREIGN' && k.pktable?.relname && t.refs.add(`${k.pktable.schemaname ?? rel.schemaname}.${k.pktable.relname}`)
  for (const d of defs ?? []) {
    const c = d.ColumnDef
    if (c) {
      const type = strings(c.typeName?.names)
      if (type.join('.') === 'cella.amount') {
        t.amounts.push({ col: c.colname, path, line: line(c.location) })
      }
      // A currency is a code, char(3), never null.
      if (c.colname === 'currency' && type.at(-1) === 'bpchar' && (c.typeName?.typmods ?? []).map((m) => m.A_Const?.ival?.ival).join() === '3' && (c.constraints ?? []).some((k) => k.Constraint?.contype === 'CONSTR_NOTNULL')) {
        t.currency = true
      }
      for (const k of c.constraints ?? []) {
        into(k.Constraint)
      }
    }
    into(d.Constraint)
  }
}

// The documents carrying a currency a table's rows are in: itself where it
// carries one, else those its foreign keys reach, followed table to table.
function documents(tables, key, seen = new Set()) {
  if (seen.has(key)) {
    return []
  }
  seen.add(key)
  const t = tables.get(key)
  return !t ? [] : t.currency ? [key] : [...new Set([...t.refs].flatMap((r) => documents(tables, r, seen)))]
}

// The amounts on a table that carries no one currency: the table carries
// none, and its foreign keys, followed table to table, reach no document
// that does, so nothing says what its amounts count the minor units of; or
// reach two, as a line keyed to an invoice and to a bill, so its amounts
// could name either.
export function unpriced(found) {
  const tables = found.money ?? new Map()
  return [...tables]
    .filter(([, t]) => t.amounts.length)
    .flatMap(([key, t]) => {
      const docs = documents(tables, key)
      return docs.length === 1
        ? []
        : t.amounts.map((a) =>
            docs.length
              ? `${a.path}:${a.line}: ${key}.${a.col} is an amount on a table whose keys reach ${docs.length} documents' currencies, ${docs.join(' and ')}, so it could name either: give the table its own currency char(3) NOT NULL DEFAULT cella.base(), or key it to one document`
              : `${a.path}:${a.line}: ${key}.${a.col} is an amount on a table that reaches no currency: give the table currency char(3) NOT NULL DEFAULT cella.base(), or a foreign key into the document that carries one`,
          )
    })
}

// What a fold, a function taking its entry as `param`, does with its
// entry's money, read from its body's trees and, for plpgsql, its parse
// `pl`: each statement's writes by `schema.table`, with the payload keys
// each column takes its value from and whether the row's `currency` is
// the entry's; the documents whose currency a refusal compares the
// entry's with; whether it reads its entry's `currency` at all, and
// whether it reads a `currency` from another object. Its entry's payload
// is `<param> -> 'payload'`, and each plpgsql variable declared or
// assigned to it; a column only ever set to NULL, as a personal figure
// whose commitment the entry keeps instead, is given nothing.
export function folded(parse, trees, pl, param) {
  const name = (r) => r?.relname && `${r.schemaname ?? ''}.${r.relname}`
  const op = (e, ops) => e?.A_Expr?.kind === 'AEXPR_OP' && ops.includes(strings(e.A_Expr.name).at(-1))
  const lit = (e) => e?.A_Const?.sval?.sval
  const fields = (e) => strings(e?.ColumnRef?.fields)
  const expr = (query) => {
    try {
      return parse(`SELECT ${query}`).stmts[0].stmt.SelectStmt.targetList[0].ResTarget.val
    } catch {
      return null
    }
  }
  const datums = pl?.datums ?? []
  const aliases = new Set()
  const isPayload = (e) =>
    (op(e, ['->']) && fields(e.A_Expr.lexpr).at(-1) === param && fields(e.A_Expr.lexpr).length <= 2 && lit(e.A_Expr.rexpr) === 'payload') ||
    (fields(e).length === 1 && aliases.has(fields(e)[0]))
  // A variable is the payload where it is declared or assigned as it, and
  // so is a subquery's column selected as it, `SELECT entry -> 'payload'
  // AS p`.
  walk(trees, (_, n) => {
    if (n.ResTarget?.name && isPayload(n.ResTarget.val)) {
      aliases.add(n.ResTarget.name)
    }
  })
  for (const d of datums) {
    const v = d.PLpgSQL_var
    if (v?.default_val && isPayload(expr(v.default_val.PLpgSQL_expr?.query))) {
      aliases.add(v.refname)
    }
  }
  walk(pl, (_, n) => {
    const a = n.PLpgSQL_stmt_assign
    const v = a && datums[a.varno]?.PLpgSQL_var
    if (v && isPayload(expr(a.expr?.PLpgSQL_expr?.query?.replace(/^[^:]*:=/, '')))) {
      aliases.add(v.refname)
    }
  })
  const key = (e) => (op(e, ['->', '->>']) && isPayload(e.A_Expr.lexpr) ? lit(e.A_Expr.rexpr) : undefined)
  const has = (e, test) => {
    let hit = false
    walk(e, (_, n) => {
      hit ||= test(n)
    })
    return hit
  }
  const entry = (n) => key(n) === 'currency'
  // The rows a set-returning function makes of a payload's member, by
  // alias: `jsonb_to_recordset(p -> 'priced') AS x (…)` reads `priced`.
  const rows = new Map()
  walk(trees, (_, n) => {
    const r = n.RangeFunction
    const call = r?.functions?.[0]?.List?.items?.[0]?.FuncCall
    const k = call && key(call.args?.[0])
    if (k && r.alias?.aliasname) {
      rows.set(r.alias.aliasname, k)
    }
  })
  const keys = (e) => {
    const out = new Set()
    walk(e, (_, n) => {
      const k = key(n) ?? (fields(n).length === 2 ? rows.get(fields(n)[0]) : undefined)
      if (k) {
        out.add(k)
      }
    })
    return out
  }
  // NULL, cast or not, or a CASE every branch of which is.
  const nil = (e) =>
    !e || e.A_Const?.isnull || (e.TypeCast && nil(e.TypeCast.arg)) ||
    (e.CaseExpr && (e.CaseExpr.args ?? []).every((w) => nil(w.CaseWhen?.result)) && nil(e.CaseExpr.defresult))
  // The call a value is, its function and its first argument where that
  // is a literal, `cella.body_folded('task.task', …)`; null for any
  // other value.
  const call = (e) => {
    const c = e?.FuncCall
    const first = c?.args?.[0]
    return c ? { fn: strings(c.funcname).join('.'), first: lit(first) ?? lit(first?.TypeCast?.arg) ?? null } : null
  }
  const write = (table, set) => {
    const given = set.filter(([, vals]) => vals.some((v) => !nil(v)))
    return {
      table,
      cols: given.map(([c]) => c),
      keys: Object.fromEntries(given.map(([c, vals]) => [c, [...new Set(vals.flatMap((v) => [...keys(v)]))]])),
      // What sets each column, but NULL: the call each value is, which
      // a body's fold is read by (`whole` in tools/powers.mjs).
      sets: Object.fromEntries(given.map(([c, vals]) => [c, vals.filter((v) => !nil(v)).map(call)])),
      currency: given.some(([c, vals]) => c === 'currency' && vals.some((v) => has(v, entry))),
    }
  }
  const writes = []
  walk(trees, (_, n) => {
    const ins = n.InsertStmt
    if (ins && name(ins.relation)) {
      const sel = ins.selectStmt?.SelectStmt
      const vals = sel?.valuesLists?.map((l) => l.List?.items ?? []) ?? (sel?.targetList ? [sel.targetList.map((t) => t.ResTarget?.val)] : [])
      const w = write(name(ins.relation), (ins.cols ?? []).map((c, i) => [c.ResTarget?.name, vals.length ? vals.map((r) => r[i]) : [{}]]).filter(([c]) => c))
      // An upsert's update gives its row what it sets, `excluded.<col>`
      // being what its insert gave.
      const conflict = ins.onConflictClause?.action === 'ONCONFLICT_UPDATE' ? ins.onConflictClause.targetList ?? [] : null
      if (conflict) {
        const set = conflict.map((t) => [t.ResTarget?.name, t.ResTarget?.val]).filter(([c, v]) => c && !nil(v))
        w.conflict = {
          cols: set.map(([c]) => c),
          currency: set.some(([c, v]) => c === 'currency' && (has(v, entry) || (fields(v)[0] === 'excluded' && fields(v)[1] === 'currency' && w.currency))),
        }
      }
      writes.push(w)
    }
    const up = n.UpdateStmt
    if (up && name(up.relation)) {
      writes.push(write(name(up.relation), (up.targetList ?? []).map((t) => [t.ResTarget?.name, [t.ResTarget?.val]]).filter(([c]) => c)))
    }
  })
  // The documents a refusal compares the entry's currency with: a plpgsql
  // IF whose condition compares it with a variable selected from a
  // document's `currency`, or with a subquery of it, and that raises.
  const held = new Map()
  const selected = (e) => {
    const s = e?.SelectStmt ?? e?.SubLink?.subselect?.SelectStmt
    const from = []
    walk(s?.fromClause, (_, n) => {
      if (n.RangeVar && name(n.RangeVar)) {
        from.push(n.RangeVar)
      }
    })
    return (s?.targetList ?? []).map((t) => {
      const f = fields(t.ResTarget?.val)
      const rel = f.at(-1) !== 'currency' ? null : f.length === 1 ? from.length === 1 && from[0] : from.find((r) => (r.alias?.aliasname ?? r.relname) === f[0])
      return rel ? name(rel) : null
    })
  }
  walk(pl, (_, n) => {
    const x = n.PLpgSQL_stmt_execsql
    if (x?.into && x.target) {
      let tree
      try {
        tree = parse(x.sqlstmt?.PLpgSQL_expr?.query ?? '').stmts[0]?.stmt
      } catch {
        return
      }
      const into = x.target.PLpgSQL_row?.fields?.map((f) => f.name) ?? [x.target.PLpgSQL_var?.refname]
      selected(tree).forEach((doc, i) => doc && into[i] && held.set(into[i], doc))
    }
  })
  const docOf = (e) => (fields(e).length === 1 && held.get(fields(e)[0])) || (e?.SubLink && selected(e)[0]) || null
  const raises = (body) => has(body, (n) => n.PLpgSQL_stmt_raise && (n.PLpgSQL_stmt_raise.elog_level ?? 21) >= 21)
  const compares = new Set()
  walk(pl, (_, n) => {
    const i = n.PLpgSQL_stmt_if
    if (!i || !raises(i.then_body)) {
      return
    }
    walk(expr(i.cond?.PLpgSQL_expr?.query), (_, c) => {
      const a = c.A_Expr
      if (a && (['AEXPR_DISTINCT', 'AEXPR_NOT_DISTINCT'].includes(a.kind) || op(c, ['=', '<>', '!=']))) {
        for (const [one, other] of [[a.lexpr, a.rexpr], [a.rexpr, a.lexpr]]) {
          const doc = has(one, entry) && docOf(other)
          if (doc) {
            compares.add(doc)
          }
        }
      }
    })
  })
  // The trees hold every expression of a plpgsql body, its conditions and
  // its variables' defaults among them.
  return {
    writes,
    compares,
    entry: has(trees, entry),
    other: has(trees, (n) => op(n, ['->', '->>']) && lit(n.A_Expr.rexpr) === 'currency' && !isPayload(n.A_Expr.lexpr)),
  }
}

// Each fold that writes an amount from its entry and does not bind it to
// one currency: every payload carrying an amount carries its document's
// currency, `currency`, which the fold reads from its entry and binds,
// writing it into the `currency` of the row the amount goes onto, where
// the table carries one, or of the document it reaches, or comparing it
// with that document's in a refusal (architecture/locales.md, "Money"). The fold
// is read by its own body: what a function it calls writes is that
// function's.
export function uncarried(found) {
  const tables = found.money ?? new Map()
  const out = []
  for (const fold of found.folds ?? []) {
    const f = found.written?.get(fold.fn.replace(/\(.*$/, ''))
    if (!f) {
      continue
    }
    const at = `${f.path}:${f.line}: ${fold.fn}, the fold of ${fold.op}`
    const amounts = f.writes.flatMap((w) => (tables.get(w.table)?.amounts ?? []).filter((a) => w.cols.includes(a.col)).map((a) => ({ w, col: a.col })))
    if (!amounts.length) {
      continue
    }
    const named = [...new Set(amounts.map((a) => `${a.w.table}.${a.col}`))].join(', ')
    if (!f.entry) {
      out.push(
        f.other
          ? `${at}, writes ${named} from its entry and reads its currency from another object than its entry: read the entry's own, p ->> 'currency' where p is its entry -> 'payload', onto a row that carries one, or refuse an entry whose currency is not the document's where the row reaches it`
          : `${at}, writes ${named} from its entry and reads no currency: carry the document's currency in the payload and read it, coalesce(p ->> 'currency', cella.base()) onto a row that carries one, or refuse an entry whose currency is not the document's where the row reaches it`,
      )
      continue
    }
    for (const { w, col } of amounts) {
      const docs = documents(tables, w.table)
      // A table reaching no one document unpriced refuses.
      if (docs.length !== 1) {
        continue
      }
      const doc = docs[0]
      if (w.conflict?.cols.includes(col) && !w.conflict.currency && !f.compares.has(doc)) {
        out.push(`${at}, gives ${w.table}.${col} its entry's amount in its upsert's update and keeps the row's currency: set currency = excluded.currency there too`)
      } else if (!(doc === w.table ? w.currency : f.writes.some((d) => d.table === doc && d.currency)) && !f.compares.has(doc)) {
        out.push(`${at}, writes ${w.table}.${col} from its entry and reads its entry's currency, but neither writes it into ${doc}.currency nor compares it with ${doc}'s in a refusal: write coalesce(p ->> 'currency', cella.base()) into the row's currency, or raise where it IS DISTINCT FROM the document's`)
      }
    }
  }
  return [...new Set(out)]
}

// Each fold's payload keys that give a `cella.amount` column a value, by
// op, with the column and the fold: what a command's request holding one
// of them must carry a `currency` beside (tools/currency.mjs).
export function amounted(found) {
  const tables = found.money ?? new Map()
  const out = new Map()
  for (const fold of found.folds ?? []) {
    const f = found.written?.get(fold.fn.replace(/\(.*$/, ''))
    for (const w of f?.writes ?? []) {
      for (const a of (tables.get(w.table)?.amounts ?? []).filter((a) => w.cols.includes(a.col))) {
        for (const key of w.keys[a.col] ?? []) {
          out.set(fold.op, [...(out.get(fold.op) ?? []), { key, column: `${w.table}.${a.col}`, fn: fold.fn }])
        }
      }
    }
  }
  return out
}

// A CHECK's `<column> IN ('a', …)`: the column and the values it lists.
function listing(e) {
  const x = e?.A_Expr
  const column = strings(x?.lexpr?.ColumnRef?.fields).at(-1)
  const items = x?.kind === 'AEXPR_IN' ? (x.rexpr?.List?.items ?? []) : []
  const values = items.map((i) => i.A_Const?.sval?.sval)
  return column && values.length && values.every((v) => v !== undefined) ? { column, values } : undefined
}

// The suspect columns declared neither personal nor not.
export function undeclared(found) {
  const declared = new Set([...found.personal, ...found.impersonal])
  return found.columns
    .filter((c) => suspect.test(c.key.split('.')[2]) && typed.has(c.type) && !declared.has(c.key))
    .map((c) => `${c.path}: ${c.key} may hold personal data: register it in cella.personal, or comment it 'not personal: why'`)
}

// Core's circle table, which a feat's or a graft's table holds a foreign
// key into for the record's owning circle.
const circleTable = (rv) => rv?.schemaname === 'circle' && rv?.relname === 'circle'

// Core's grantees, the circles and roles a mandate, a procedure's party
// or a motion's author is keyed into: the other key a feat's or a
// graft's table may hold out of its schema.
const granteeTable = (rv) => rv?.schemaname === 'circle' && rv?.relname === 'grantee'

// Core's people, which a feat's or a graft's table may hold a foreign key
// into for the person a row names.
const personTable = (rv) => rv?.schemaname === PEOPLE && rv?.relname === 'person'

// An ALTER TABLE command that binds a table's `circle` to its owning
// circle: a foreign key into core's circle table, or the assembly by
// default. A core graft joining the circles binds the tables of the core
// feats it joins so, which those feats, knowing no circle, cannot.
const binds = (c) =>
  (c?.subtype === 'AT_AddConstraint' && c.def?.Constraint?.contype === 'CONSTR_FOREIGN' && circleTable(c.def.Constraint.pktable) && strings(c.def.Constraint.fk_attrs).join() === 'circle') ||
  (c?.subtype === 'AT_ColumnDefault' && c.name === 'circle' && strings(c.def?.FuncCall?.funcname).join('.') === 'circle.assembly' && !(c.def.FuncCall.args ?? []).length)

// Whether a table's columns name its owning circle: `circle`, text, never
// null, a foreign key into core's circle table, by the column or by a
// constraint of the table.
function owning(defs) {
  const col = (defs ?? []).map((d) => d.ColumnDef).find((c) => c?.colname === 'circle')
  if (!col || strings(col.typeName?.names).at(-1) !== 'text') {
    return false
  }
  const kinds = (col.constraints ?? []).map((c) => c.Constraint)
  const required = kinds.some((c) => c?.contype === 'CONSTR_NOTNULL' || c?.contype === 'CONSTR_PRIMARY')
  const keyed =
    kinds.some((c) => c?.contype === 'CONSTR_FOREIGN' && circleTable(c.pktable)) ||
    (defs ?? []).some((d) => d.Constraint?.contype === 'CONSTR_FOREIGN' && circleTable(d.Constraint.pktable) && strings(d.Constraint.fk_attrs).join() === 'circle')
  return required && keyed
}

// The columns a table's definitions key into core's circle table, whatever
// they are named, by the column or by a constraint of the table: a copy
// of a circle, which a link keeps none of (`links`).
function circled(defs) {
  return (defs ?? []).flatMap((d) => {
    if (d.ColumnDef) {
      return (d.ColumnDef.constraints ?? []).some((c) => c.Constraint?.contype === 'CONSTR_FOREIGN' && circleTable(c.Constraint.pktable)) ? [d.ColumnDef.colname] : []
    }
    return d.Constraint?.contype === 'CONSTR_FOREIGN' && circleTable(d.Constraint.pktable) ? strings(d.Constraint.fk_attrs) : []
  })
}

// The tables of a feat or a graft that name no owning circle and are no
// registry, a table its migrations fill, the same in every scope, which
// is commented 'registry: why'.
export function unowned(found) {
  const registries = found.registries ?? new Set()
  return (found.tables ?? [])
    .filter((t) => !t.owned && !registries.has(t.key) && !found.links?.has(t.key))
    .map((t) => `${t.path}: ${t.key} names no owning circle: give it circle text NOT NULL REFERENCES circle.circle, or comment it 'registry: why'`)
}

// A link's ends, as its comment declares them, `'link: <column> =
// <schema>.<table>.<key>, …'`: each a match of its column, the end's
// schema, table and key, or null where it says no end. Core's
// `circle.scoped` reads the comment by the same pattern.
const END = /^([a-z_][a-z0-9_]*)\s*=\s*([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)$/
export const ends = (said) => said.replace(/^link:/, '').split(',').map((e) => e.trim().match(END))

// A graft's tables, each a link table, a record of its own or a registry
// (architecture/grafts.md, "Link tables"). A link table declares its ends, each
// a column of its row and the table and key of a feat the graft joins;
// it names no circle and reads by core's policy `ends` alone, never a
// reading policy of its own. A record of its own names its circle and is
// commented 'record: why', and none is excepted.
// A graft's op binds a record of a feat it joins past its own, so it
// registers that end, the circle core's guard on the power judges too
// (`circle_person.register_binding`), unless its graft declares it binds
// nothing past its record but a member, which is no end, as a person is
// (`circle_person.register_unbound`), with no exception, and a member
// declared of an op that is neither its graft's op with a power nor a
// feat's op with a power that a guard of its graft is on is refused
// (architecture/grafts.md, "Permission propagation"). That an op registers
// every end it binds, and no other, `cella check flows` holds
// (tools/flows.mjs); that a declared member names a member, no tool sees.
export function bindings(found) {
  const out = []
  const bound = new Set((found.bindings ?? []).map((b) => b.op))
  const unbound = new Set((found.unbound ?? []).map((u) => u.op))
  const ops = (found.powers ?? []).filter((p) => p.graft)
  for (const p of ops.filter((p) => !bound.has(p.op) && !unbound.has(p.op))) {
    out.push(`${p.path ?? p.owner}: ${p.op} registers a power and no end it binds: register the circle of each record its link binds, by circle_person.register_binding, with the power that end's feat names, or, where it binds nothing past its record but a member, which is no end, declare each payload member naming one by circle_person.register_unbound (architecture/grafts.md, "Permission propagation")`)
  }
  const graftOps = new Set(ops.map((p) => p.op))
  const powered = new Set((found.powers ?? []).map((p) => p.op))
  const guarded = (u) => powered.has(u.op) && (found.guards ?? []).some((g) => g.op === u.op && g.owner === u.owner)
  for (const u of (found.unbound ?? []).filter((u) => !graftOps.has(u.op) && !guarded(u))) {
    out.push(`${u.at ?? u.owner}: declares the member ${u.member} of ${u.op}, which is no graft's op with a power, nor a feat's op with a power its graft guards: declare a member only of an op its graft registers a power for, or of a feat's op its graft guards (architecture/grafts.md, "Permission propagation")`)
  }
  return out
}

export function links(found) {
  const out = []
  const linked = found.links ?? new Map()
  const kept = (key) => found.registries?.has(key) || found.records?.has(key)
  const columns = (key) => found.relations?.get(key)?.names ?? []
  const tables = (found.tables ?? []).filter((t) => t.graft)
  for (const t of tables) {
    const link = linked.get(t.key)
    if (!link && !kept(t.key)) {
      out.push(`${t.path}: ${t.key} is neither a link, a record of its own nor a registry: declare a link's ends, commented 'link: <column> = <schema>.<table>.<key>, …', and drop its circle, or comment a record of its own 'record: why' (architecture/grafts.md, "Link tables")`)
    }
    if (!link) {
      continue
    }
    if (columns(t.key).includes('circle')) {
      out.push(`${t.path}: ${t.key} is a link and names a circle: a link keeps no circle of its own and reads where every end reads; drop its circle (architecture/grafts.md, "Link tables")`)
    }
    for (const col of new Set(found.relations?.get(t.key)?.circled ?? [])) {
      if (col !== 'circle') {
        out.push(`${t.path}: ${t.key} is a link and keeps a copy of a circle in ${col}, keyed into circle.circle: a link keeps no circle of its own and reads where every end reads; drop ${col} (architecture/grafts.md, "Link tables")`)
      }
    }
    for (const p of found.policies?.get(t.key)?.values() ?? []) {
      if (p.reads && !p.guards) {
        out.push(`${p.path}: the policy ${p.name} on ${t.key}, a link, reads by a policy of its own: a link reads where every end reads, by core's policy ends; drop it (architecture/grafts.md, "Link tables")`)
      }
    }
    for (const [i, end] of ends(link.said).entries()) {
      if (!end) {
        out.push(`${link.path}: the link on ${t.key} says '${link.said}': declare each end as <column> = <schema>.<table>.<key>, the ends parted by commas (end ${i + 1})`)
        continue
      }
      const [, column, schema, table, key] = end
      if (!columns(t.key).includes(column)) {
        out.push(`${link.path}: the link on ${t.key} names its column ${column}, which ${t.key} lacks`)
      }
      if (!link.joins.includes(schema)) {
        out.push(`${link.path}: the link on ${t.key} ends at ${schema}.${table}, of no feat ${link.graft} joins: a link's ends are records of the feats it joins`)
      } else if (!columns(`${schema}.${table}`).includes(key)) {
        out.push(`${link.path}: the link on ${t.key} ends at ${schema}.${table}.${key}, no column of a table ${schema} makes`)
      }
    }
  }
  for (const key of linked.keys()) {
    if (!tables.some((t) => t.key === key)) {
      out.push(`${linked.get(key).path}: declares ${key} a link, which its graft makes no table of`)
    }
  }
  return out
}

// A row-level policy a slice makes, by its table and name: whether it
// reads (FOR SELECT or ALL, permissive), whether it is the guards role's
// alone, and whether its test is of a known pattern.
function policy(b, s, found) {
  const table = `${b.table.schemaname}.${b.table.relname}`
  const roles = (b.roles ?? []).map((r) => (r.RoleSpec?.roletype === 'ROLESPEC_PUBLIC' ? 'public' : r.RoleSpec?.rolename))
  const map = (found.policies ??= new Map()).get(table) ?? new Map()
  found.policies.set(table, map)
  map.set(b.policy_name, {
    name: b.policy_name,
    path: found.at,
    reads: ['all', 'select'].includes(b.cmd_name) && b.permissive === true,
    guards: roles.length > 0 && roles.every((r) => r === 'cella_guards'),
    known: b.qual ? pattern(b.qual, s, found, false, b.table) : false,
  })
}

// Whether a policy's test is of a known pattern (architecture/graft-placement.md,
// "Reading"): an OR of the terms below, each opening no more than a
// mandate, the reader's own row or a graft's reach does. An AND reads no
// more than any of its parts, so it is known where one part is.
//   (SELECT cella.sees('<feat>'))           a write's transaction
//   (SELECT cella.writing())                the same, on a secret ballot
//   circle = ANY ((SELECT cella.circles('<feat>'))::text[])
//   circle = ANY ((SELECT circle.reads('{<feat>,…}'))::text[])
//   <column> = cella.reader()               the reader's own rows, or
//   cella.reader() IN (<column>, …)         those of any of its columns
//   cella.reaches('<feat>', <column>)       a graft's reach, or as a set,
//   <column> = ANY ((SELECT cella.reached('<feat>'))::text[])
//   EXISTS (SELECT FROM <its own table> t WHERE t.<column> = <guarded table>.<column> …)
//                                           a row of a table of its own,
//                                           not a registry, tied to the
//                                           guarded row and read under
//                                           that table's policy
// where '<feat>' is the slice's own name or, a graft's, a feat it joins.
// In a definer function, which reads as its owner, a superuser,
// cella.sees answers for the owner and a table of its own reads past its
// policy: there the test reads (SELECT circle.whole()), which asks the
// session's login, in their place. `table` is the table a policy guards;
// a test that guards no table, a view's or a definer's, reads by no
// EXISTS.
function pattern(qual, s, found, definer = false, table = null) {
  const names = new Set([s.own, ...s.feats])
  const registries = found.registries ?? new Set()
  const lit = (n) => n?.A_Const?.sval?.sval
  const call = (n) => (n?.FuncCall ? { fn: strings(n.FuncCall.funcname).join('.'), args: n.FuncCall.args ?? [] } : null)
  const asked = (n) => {
    const q = n?.SubLink?.subLinkType === 'EXPR_SUBLINK' ? n.SubLink.subselect?.SelectStmt : null
    return q && !q.fromClause && q.targetList?.length === 1 ? call(q.targetList[0].ResTarget?.val) : null
  }
  const column = (n, name) => {
    const f = strings(n?.ColumnRef?.fields)
    return f.length > 0 && (!name || f.at(-1) === name)
  }
  const reader = (n) => call(n)?.fn === 'cella.reader' && call(n).args.length === 0
  const own = new Set((found.tables ?? []).filter((t) => t.key.split('.')[0] === s.own).map((t) => t.key))
  const term = (n) => {
    const bool = n?.BoolExpr
    if (bool?.boolop === 'OR_EXPR') {
      return bool.args.every(term)
    }
    if (bool?.boolop === 'AND_EXPR') {
      return bool.args.some(term)
    }
    const a = asked(n)
    if (!definer && a?.fn === 'cella.sees' && a.args.length === 1 && names.has(lit(a.args[0]))) {
      return true
    }
    if (definer && a?.fn === 'circle.whole' && a.args.length === 0) {
      return true
    }
    if (a?.fn === 'cella.writing' && a.args.length === 0) {
      return true
    }
    const e = n?.A_Expr
    if (e?.kind === 'AEXPR_OP_ANY' && strings(e.name).join() === '=' && column(e.lexpr)) {
      const r = asked(e.rexpr?.TypeCast?.arg)
      if (r?.fn === 'cella.reached' && r.args.length === 1 && names.has(lit(r.args[0]))) {
        return true
      }
    }
    if (e?.kind === 'AEXPR_OP_ANY' && strings(e.name).join() === '=' && column(e.lexpr, 'circle')) {
      const r = asked(e.rexpr?.TypeCast?.arg)
      const feats = (lit(r?.args[0]) ?? '').match(/^\{(.+)\}$/)?.[1].split(',') ?? []
      if (r?.fn === 'cella.circles' && r.args.length === 1 && names.has(lit(r.args[0]))) {
        return true
      }
      if (r?.fn === 'circle.reads' && r.args.length === 1 && feats.length && feats.every((f) => names.has(f))) {
        return true
      }
    }
    if (e?.kind === 'AEXPR_OP' && strings(e.name).join() === '=' && ((column(e.lexpr) && reader(e.rexpr)) || (reader(e.lexpr) && column(e.rexpr)))) {
      return true
    }
    if (e?.kind === 'AEXPR_IN' && strings(e.name).join() === '=' && reader(e.lexpr) && (e.rexpr?.List?.items ?? []).every((x) => column(x))) {
      return true
    }
    const c = call(n)
    if (c?.fn === 'cella.reaches' && c.args.length === 2 && names.has(lit(c.args[0])) && column(c.args[1])) {
      return true
    }
    if (!definer && table && n?.SubLink?.subLinkType === 'EXISTS_SUBLINK') {
      let plain = true
      walk(n.SubLink.subselect, (key, x) => {
        if (key === 'RangeVar' && !own.has(`${x.schemaname}.${x.relname}`)) {
          plain = false
        }
        if ((key === 'FuncCall' && strings(x.funcname).join('.') !== 'cella.reader') || key === 'RangeFunction' || key === 'RangeSubselect' || key === 'SubLink') {
          plain = false
        }
      })
      return plain && tied(n.SubLink.subselect.SelectStmt)
    }
    return false
  }
  // Whether an EXISTS's subquery reads a table of the slice's own that is
  // not a registry, which every reader reads, and a conjunct of its WHERE
  // equates a column of one such table to a column of the guarded row,
  // qualified by the guarded table's name: one reading no table, only a
  // registry, or tied to no column of the guarded row is true of every row.
  const tied = (q) => {
    const bound = new Set()
    const read = new Set()
    const from = (x) => {
      if (x?.JoinExpr) {
        from(x.JoinExpr.larg)
        from(x.JoinExpr.rarg)
      } else if (x?.RangeVar) {
        const name = x.RangeVar.alias?.aliasname ?? x.RangeVar.relname
        bound.add(name)
        if (!registries.has(`${x.RangeVar.schemaname}.${x.RangeVar.relname}`)) {
          read.add(name)
        }
      }
    }
    ;(q?.fromClause ?? []).forEach(from)
    // A table of the subquery's named as the guarded one hides it.
    if (read.size === 0 || bound.has(table.relname)) {
      return false
    }
    const inner = (x) => {
      const f = strings(x?.ColumnRef?.fields)
      return f.length === 2 && read.has(f[0])
    }
    const outer = (x) => {
      const f = strings(x?.ColumnRef?.fields)
      return (f.length === 2 && f[0] === table.relname) || (f.length === 3 && f[0] === table.schemaname && f[1] === table.relname)
    }
    const where = q.whereClause?.BoolExpr?.boolop === 'AND_EXPR' ? q.whereClause.BoolExpr.args : q.whereClause ? [q.whereClause] : []
    return where.some((t) => {
      const e = t?.A_Expr
      return e?.kind === 'AEXPR_OP' && strings(e.name).join() === '=' && ((inner(e.lexpr) && outer(e.rexpr)) || (outer(e.lexpr) && inner(e.rexpr)))
    })
  }
  return term(qual)
}

// The tables of a feat or a graft that no reader reads by a policy of a
// known pattern, and the policies that read by none (architecture/graft-placement.md,
// "Reading"). Core's circles put each table under row-level security,
// forced, as it is made: a table naming its owning circle under the
// policy `circle`, which a slice may drop for its own, and a registry
// under `registry`, which every reader reads. A slice's policy that reads
// is of a known pattern, or opens rows to every reader and is commented
// 'shared: why'; the guards role's reads the whole.
export function unread(found) {
  const registries = found.registries ?? new Set()
  const out = []
  for (const t of found.tables ?? []) {
    if (!t.owned && !registries.has(t.key)) {
      continue
    }
    const own = [...(found.policies?.get(t.key)?.values() ?? [])].filter((p) => p.reads && !p.guards)
    for (const p of own.filter((p) => !p.known && !p.shared)) {
      out.push(`${p.path}: the policy ${p.name} on ${t.key} reads by no known pattern: read by the owning circle, the reader's own row, a graft's reach or a row of its own table, or comment it 'shared: why'`)
    }
    if (t.owned && found.uncircled?.has(t.key) && own.length === 0) {
      out.push(`${t.path}: ${t.key} drops core's policy circle and has no read policy of its own: give it the personal row's (architecture/graft-placement.md, "Reading")`)
    }
  }
  return out
}

// A function a slice makes, by its call signature, so one overload is
// never read as another: whether it runs as its owner and returns rows,
// a table, a set, a record or a composite, what it takes and returns,
// the query it returns, and its comment. A later CREATE OR REPLACE makes
// it anew; ALTER FUNCTION … SECURITY changes how it runs.
function made(b, name, sig, s, found) {
  const opt = (k) => b.options?.find((x) => x.DefElem.defname === k)?.DefElem.arg
  const params = (b.parameters ?? []).map((p) => p.FunctionParameter)
  const outs = params.filter((p) => ['FUNC_PARAM_OUT', 'FUNC_PARAM_INOUT', 'FUNC_PARAM_TABLE'].includes(p.mode))
  const type = strings(b.returnType?.names)
  const relation = type.length > 1 && type[0] !== 'pg_catalog' && ((found.composites?.has(type.join('.')) ?? false) || (found.tables ?? []).some((t) => t.key === type.join('.')))
  const rows = b.returnType?.setof === true || params.some((p) => p.mode === 'FUNC_PARAM_TABLE') || outs.length > 1 || type.at(-1) === 'record' || relation
  const atomic = b.sql_body?.List?.items?.[0]?.List?.items
  ;(found.functions ??= new Map()).set(sig, {
    name,
    sig,
    path: found.at,
    scope: s,
    definer: opt('security')?.Boolean?.boolval === true,
    rows,
    lang: opt('language')?.String?.sval,
    takes: params.filter((p) => !['FUNC_PARAM_OUT', 'FUNC_PARAM_TABLE'].includes(p.mode)).map((p) => p.name),
    returns: outs.map((p) => p.name),
    body: atomic ? { stmts: atomic.map((stmt) => ({ stmt })) } : strings(opt('as')?.List?.items)[0] ?? null,
    // Its comment outlives a CREATE OR REPLACE, as the function does.
    comment: found.functions?.get(sig)?.comment ?? null,
  })
}

// Who may call a function a slice or a node's core makes, by name:
// whether it runs as its owner, its comment, whether PUBLIC may call it,
// as Postgres lets it by default, and the roles granted EXECUTE. A CREATE
// OR REPLACE keeps its privileges, as Postgres does; a drop takes them.
// Kept by `sig`, its call signature, so one overload's privileges are
// never read as another's.
function callable(b, name, sig, found) {
  const was = found.callable?.get(sig)
  ;(found.callable ??= new Map()).set(sig, {
    name,
    sig,
    path: found.at,
    definer: b.options?.find((x) => x.DefElem.defname === 'security')?.DefElem.arg?.Boolean?.boolval === true,
    comment: was?.comment ?? null,
    public: was?.public ?? true,
    roles: was?.roles ?? new Set(),
  })
}

// Postgres's own name for an argument's type, whatever it is spelled:
// the catalog's own schema dropped, since every alias the grammar does
// not already fold to it resolves there too (`int`, `integer` and
// `int4` all parse to pg_catalog.int4, as `varchar` and `character
// varying` do to pg_catalog.varchar); an unquoted identifier already
// lowercased by the grammar itself, a quoted one's case kept as
// written; and an array kept to one spelling whatever names it or how
// many dimensions it gives — brackets, the catalog's internal name for
// it (`_text`), or several bracket pairs — since Postgres takes
// `text[3]`, `text[]` and `text[][]` alike as one type, the array of
// text.
function typeName(t) {
  const parts = strings(t?.names)
  const rest = parts[0] === 'pg_catalog' ? parts.slice(1) : parts
  const internal = rest.length === 1 && rest[0].startsWith('_')
  const base = internal ? rest[0].slice(1) : rest.join('.')
  const array = internal || (t?.arrayBounds ?? []).length > 0
  return array ? `${base}[]` : base
}

// A function's call signature: its schema-qualified name and the types
// of the arguments that decide its overload, each normalised to
// Postgres's own name for it (`typeName`), so one overload is spelled
// one way whatever the CREATE and the REVOKE or GRANT each call it —
// whitespace, an argument's name and a default's value all stripped
// too. Never an output-only parameter, a RETURNS TABLE column neither:
// GRANT and DROP name a function by its input arguments alone, as
// Postgres resolves it.
function signature(name, params) {
  const args = (params ?? [])
    .map((p) => p.FunctionParameter)
    .filter((p) => p && !['FUNC_PARAM_OUT', 'FUNC_PARAM_TABLE'].includes(p.mode))
    .map((p) => `${p.mode === 'FUNC_PARAM_VARIADIC' ? 'variadic ' : ''}${typeName(p.argType)}`)
  return `${name}(${args.join(',')})`
}

// The function a statement names, in a map kept by call signature: the
// overload its arguments name, or, naming no arguments at all, the sole
// function of that name, as Postgres resolves it, and none where more
// than one overload exists.
function overload(map, name, obj) {
  if (obj?.args_unspecified) {
    const named = [...(map?.values() ?? [])].filter((fn) => fn.name === name)
    return named.length === 1 ? named[0] : undefined
  }
  return map?.get(signature(name, obj?.objfuncargs))
}

// A GRANT or a REVOKE of EXECUTE, or of ALL, on one or more functions
// named by their call signature, naming no arguments at all, which
// Postgres resolves to the sole function of that name and refuses as
// ambiguous where more than one overload exists, or on every function
// or routine of a schema (ALL FUNCTIONS, ALL ROUTINES): it reaches only
// what the migrations before it have already made, since found.callable
// spans every owner's files read so far, the conservative order
// Postgres itself keeps, as the statement reaches only what exists when
// it runs. REVOKE GRANT OPTION FOR EXECUTE takes back only the right to
// grant EXECUTE on, never EXECUTE itself, so it changes nothing here; a
// later GRANT … TO PUBLIC undoes an earlier revoke the same way, named
// or schema-wide.
function granted(b, found, fail) {
  if (b.privileges && !b.privileges.some((p) => p.AccessPriv?.priv_name === 'execute')) {
    return
  }
  if (!b.is_grant && b.grant_option) {
    return
  }
  const fns = []
  for (const obj of b.objects ?? []) {
    if (obj.ObjectWithArgs?.args_unspecified) {
      const name = strings(obj.ObjectWithArgs.objname).join('.')
      const named = [...(found.callable?.values() ?? [])].filter((fn) => fn.name === name)
      if (named.length > 1) {
        fail(`${b.is_grant ? 'grants' : 'revokes'} on ${name}, naming no arguments: ${name} is overloaded, which Postgres refuses as ambiguous`)
      } else if (named.length === 1) {
        fns.push(named[0])
      }
    } else if (obj.ObjectWithArgs) {
      const fn = found.callable?.get(signature(strings(obj.ObjectWithArgs.objname).join('.'), obj.ObjectWithArgs.objfuncargs))
      if (fn) {
        fns.push(fn)
      }
    } else if (obj.String?.sval) {
      for (const fn of found.callable?.values() ?? []) {
        if (fn.name.split('.')[0] === obj.String.sval) {
          fns.push(fn)
        }
      }
    }
  }
  for (const fn of fns) {
    for (const g of b.grantees ?? []) {
      if (g.RoleSpec?.roletype === 'ROLESPEC_PUBLIC') {
        fn.public = b.is_grant === true
      } else if (g.RoleSpec?.rolename) {
        fn.roles[b.is_grant ? 'add' : 'delete'](g.RoleSpec.rolename)
      }
    }
  }
}

// What each arm of a query shows, column by column, down to the tables
// its columns come from (architecture/graft-placement.md, "Reading"): each column's name
// and the `schema.table.column`s it shows outside a sum or a count, of a
// scalar subquery only what that returns; and how a column reference
// resolves in the arm. A `*` shows every column of what it reads, and a
// column of a WITH query, of a subquery in its FROM or of a view a slice
// makes shows the columns that query shows, so a column is read behind
// them as it is where it is named.
function lineage(stmt, found, ctes = new Map(), outer = new Map(), seen = new Set()) {
  const arms = (q) => (q?.op && q.op !== 'SETOP_NONE' ? [...arms(q.larg), ...arms(q.rarg)] : [q])
  const unknown = { names: null, col: () => [] }
  // A query read as a relation: its columns' names, the aliases it is
  // given first, and what each shows across its arms.
  const derived = (q, aliases, ctes, outer, seen) => {
    const shows = lineage(q, found, ctes, outer, seen).map((a) => a.columns)
    const names = (shows[0] ?? []).map((c, i) => aliases?.[i] ?? c.name)
    return { names, col: (n) => shows.flatMap((s) => s[names.indexOf(n)]?.cols ?? []) }
  }
  const relation = (key, seen) => {
    const r = found.relations?.get(key)
    if (!r?.view || seen.has(key)) {
      return { names: r?.names ?? null, col: (n) => [`${key}.${n}`] }
    }
    const through = derived(r.view.query.SelectStmt, r.names, new Map(), new Map(), new Set([...seen, key]))
    return { names: through.names, col: (n) => [`${key}.${n}`, ...through.col(n)] }
  }
  // The WITH queries a select reads, each seeing those before it.
  const withs = (q, ctes) => {
    const out = new Map(ctes)
    for (const c of (q?.withClause?.ctes ?? []).map((x) => x.CommonTableExpr)) {
      out.set(c.ctename, c.ctequery?.SelectStmt ? derived(c.ctequery.SelectStmt, strings(c.aliascolnames), out, outer, seen) : unknown)
    }
    return out
  }
  const scope = withs(stmt, ctes)
  return arms(stmt).map((q) => {
    const ctes = withs(q, scope)
    const sources = new Map()
    const from = (n) => {
      if (n?.RangeVar) {
        const rv = n.RangeVar
        const src = rv.schemaname ? relation(`${rv.schemaname}.${rv.relname}`, seen) : ctes.get(rv.relname) ?? unknown
        sources.set(rv.alias?.aliasname ?? rv.relname, src)
      } else if (n?.RangeSubselect) {
        const rs = n.RangeSubselect
        const src = rs.subquery?.SelectStmt ? derived(rs.subquery.SelectStmt, strings(rs.alias?.colnames), ctes, new Map([...outer, ...sources]), seen) : unknown
        sources.set(rs.alias?.aliasname ?? '', src)
      } else if (n?.RangeFunction) {
        sources.set(n.RangeFunction.alias?.aliasname ?? '', unknown)
      } else if (n?.JoinExpr) {
        from(n.JoinExpr.larg)
        from(n.JoinExpr.rarg)
      }
    }
    ;(q?.fromClause ?? []).forEach(from)
    const resolve = (ref) => {
      const f = strings(ref.fields)
      if (f.length >= 2) {
        return (sources.get(f.at(-2)) ?? outer.get(f.at(-2)))?.col(f.at(-1)) ?? []
      }
      const here = [...sources.values()].flatMap((s) => s.col(f[0]))
      return here.length || !f.length ? here : [...outer.values()].flatMap((s) => s.col(f[0]))
    }
    const expr = (n) => {
      const out = []
      const visit = (key, x) => {
        if (key === 'ColumnRef') {
          out.push(...resolve(x))
        } else if (key === 'FuncCall' && aggregate(x)) {
          return
        } else if (key === 'SubLink') {
          const inner = x.subselect?.SelectStmt
          if (inner) {
            out.push(...lineage(inner, found, ctes, new Map([...outer, ...sources]), seen).flatMap((a) => a.columns.flatMap((c) => c.cols)))
          }
        } else if (Array.isArray(x)) {
          x.forEach((y) => visit(key, y))
        } else if (x && typeof x === 'object') {
          for (const [k, y] of Object.entries(x)) {
            visit(k, y)
          }
        }
      }
      visit(null, n)
      return out
    }
    const columns = (q?.targetList ?? []).flatMap((t) => {
      const v = t.ResTarget.val
      const fields = v?.ColumnRef?.fields ?? []
      if (!fields.at(-1)?.A_Star) {
        return [{ name: t.ResTarget.name ?? strings(fields).at(-1) ?? '?column?', cols: expr(v) }]
      }
      const f = strings(fields)
      const of = f.length ? [sources.get(f.at(-1))].filter(Boolean) : [...sources.values()]
      // A star over what the check knows no columns of shows what it can.
      return of.flatMap((s) => (s.names ? s.names.map((n) => ({ name: n, cols: s.col(n) })) : [{ name: '*', cols: [] }]))
    })
    return { columns, resolve }
  })
}

// The SECURITY DEFINER functions declared 'audience: …', a slice's or a
// node's core's, that any login may call (architecture/graft-placement.md, "Reading"). Such a
// function reads as its owner, past every policy, and shares what its
// comment declares with whoever calls it, and Postgres grants EXECUTE on
// a function to PUBLIC: so it revokes it there and grants it to the app,
// and to whatever else calls it, the guards' role where a guard does.
// Named by its signature, `sig`, so the fix names the open overload.
export function executes(found) {
  const out = []
  const guarded = guardsCall(found)
  for (const f of found.callable?.values() ?? []) {
    if (!f.definer || !/^audience:/.test(f.comment ?? '')) {
      continue
    }
    if (f.public) {
      out.push(`${f.path}: ${f.name} runs as its owner and declares its audience, yet any login may call it: REVOKE EXECUTE ON FUNCTION ${f.sig} FROM PUBLIC where it is made (architecture/graft-placement.md, "Reading")`)
    }
    if (!f.roles.has('cella_app')) {
      out.push(`${f.path}: ${f.name} runs as its owner and declares its audience, and the app may not call it: GRANT EXECUTE ON FUNCTION ${f.sig} TO cella_app, and to cella_guards where a guard calls it (architecture/graft-placement.md, "Reading")`)
    }
    if (guarded.has(f.name) && !f.roles.has('cella_guards')) {
      out.push(`${f.path}: ${f.name} runs as its owner and declares its audience, and the guard ${guarded.get(f.name)} calls it as cella_guards, who may not: GRANT EXECUTE ON FUNCTION ${f.sig} TO cella_guards (architecture/graft-placement.md, "Reading")`)
    }
  }
  return out
}

// The functions each registered guard calls as the guards' role, by name,
// each with the guard that reaches it: what its body calls, and what the
// views and the invoker functions it reads and calls call in turn, since a
// view's call is checked as its caller's; a definer function's calls run
// as its owner, and the walk stops there, or never starts at a definer
// guard.
function guardsCall(found) {
  const reached = new Map()
  const bodies = [...(found.bodies?.values() ?? [])]
  const definer = (name) => [...(found.callable?.values() ?? [])].some((c) => c.name === name && c.definer)
  for (const g of (found.guards ?? []).filter((g) => g.fn && !definer(g.fn.split('(')[0]))) {
    const todo = [g.fn.split('(')[0]]
    const seen = new Set()
    while (todo.length) {
      const name = todo.pop()
      if (seen.has(name)) {
        continue
      }
      seen.add(name)
      for (const b of bodies.filter((b) => b.name === name)) {
        for (const next of [...b.calls, ...[...b.reads].filter((r) => found.bodies.get(r)?.view)]) {
          if (!reached.has(next)) {
            reached.set(next, g.fn)
          }
          if (!definer(next)) {
            todo.push(next)
          }
        }
      }
    }
  }
  return reached
}

// What a keyed arm shows that its digest does not key, or null
// (architecture/graft-placement.md, "Reading"): keyed are the relations whose column the
// arm compares with sha256(<argument>), and each one an equality of their
// columns, in a WHERE or in a join's ON or USING, ties to a keyed one.
// A test keys and ties only the relations whose rows it narrows: a
// WHERE its own query's, never an outer one's, and an outer join's ON
// only its nullable side's, so a scalar subquery's tie or a left join's
// never keys what the arm returns whole. A relation read beside them and
// tied by nothing, as a second copy of the keyed table in a cross join,
// answers every row it holds to whoever holds one secret. Only a table
// read in the arm itself is keyed or shown: a subquery in its FROM, a
// WITH query, a view or a function may mix its rows before the digest
// is compared, by a cross join, a sum or a window inside it. A scalar
// subquery the arm shows is read the same way, its relations tied by
// its own WHERE to the arm's. An unqualified column is the relation's
// that has it, and keys or ties none where more than one might.
function unkeyed(q, found, column, digest) {
  const and = (n) => (n?.BoolExpr?.boolop === 'AND_EXPR' ? n.BoolExpr.args.flatMap(and) : n ? [n] : [])
  const nodes = []
  const keyed = new Set()
  // [from, to]: where from is keyed, so is to.
  const ties = []
  const shown = []
  // Each test with the relations whose rows it narrows: a WHERE its
  // query's own, an inner join's ON both its sides', an outer join's ON
  // only its nullable side's, a full join's none.
  const tie = (a, b, narrows) => {
    if (narrows.has(b)) {
      ties.push([a, b])
    }
    if (narrows.has(a)) {
      ties.push([b, a])
    }
  }
  const read = (q, outer) => {
    const here = new Map()
    const tests = []
    const item = (n) => {
      if (n?.JoinExpr) {
        const j = n.JoinExpr
        const l = item(j.larg)
        const r = item(j.rarg)
        const narrows = new Set({ JOIN_INNER: [...l, ...r], JOIN_LEFT: r, JOIN_RIGHT: l }[j.jointype] ?? [])
        tests.push(...and(j.quals).map((t) => [t, narrows]))
        for (const c of strings(j.usingClause)) {
          const has = (id) => nodes[id].names?.includes(c)
          for (const a of l.filter(has)) {
            r.filter(has).forEach((b) => tie(a, b, narrows))
          }
        }
        return [...l, ...r]
      }
      const rv = n?.RangeVar
      const key = rv?.schemaname ? `${rv.schemaname}.${rv.relname}` : null
      const r = key ? found.relations?.get(key) : null
      const alias = rv ? rv.alias?.aliasname ?? rv.relname : (n?.RangeSubselect ?? n?.RangeFunction)?.alias?.aliasname ?? ''
      nodes.push({ alias, table: Boolean(key) && !r?.view, names: key && !r?.view ? r?.names ?? null : null })
      here.set(alias, nodes.length - 1)
      return [nodes.length - 1]
    }
    const own = new Set((q.fromClause ?? []).flatMap(item))
    tests.push(...and(q.whereClause).map((t) => [t, own]))
    const scope = [here, ...outer]
    const of = (ref) => {
      const p = strings(ref.fields)
      for (const s of scope) {
        if (p.length >= 2) {
          if (s.has(p.at(-2))) {
            return [s.get(p.at(-2))]
          }
          continue
        }
        const has = [...s.values()].filter((id) => nodes[id].names?.includes(p[0]))
        const blind = [...s.values()].filter((id) => !nodes[id].names)
        if (has.length || blind.length) {
          return [...has, ...blind]
        }
      }
      return []
    }
    const one = (n) => {
      const a = n?.ColumnRef ? of(n.ColumnRef) : []
      return a.length === 1 ? a[0] : null
    }
    for (const [t, narrows] of tests) {
      const e = t.A_Expr
      if (e?.kind !== 'AEXPR_OP' || strings(e.name).join() !== '=') {
        continue
      }
      const k = digest(e.lexpr) ? e.rexpr : digest(e.rexpr) ? e.lexpr : null
      if (k && column(k, of) && narrows.has(one(k))) {
        keyed.add(one(k))
      }
      const [l, r] = [one(e.lexpr), one(e.rexpr)]
      if (l !== null && r !== null && l !== r) {
        tie(l, r, narrows)
      }
    }
    const visit = (key, x) => {
      if (key === 'ColumnRef') {
        const p = strings(x.fields)
        const star = x.fields.at(-1)?.A_Star
        const alias = star && p.length ? scope.find((s) => s.has(p.at(-1)))?.get(p.at(-1)) : undefined
        shown.push(...(!star ? of(x) : !p.length ? [...here.values()] : alias === undefined ? [] : [alias]))
      } else if (key === 'SubLink') {
        const inner = x.subselect?.SelectStmt
        const arms = (s) => (s?.op && s.op !== 'SETOP_NONE' ? [...arms(s.larg), ...arms(s.rarg)] : [s])
        for (const a of inner ? arms(inner) : []) {
          read(a, scope)
        }
      } else if (Array.isArray(x)) {
        x.forEach((y) => visit(key, y))
      } else if (x && typeof x === 'object') {
        for (const [k, y] of Object.entries(x)) {
          visit(k, y)
        }
      }
    }
    visit(null, q.targetList ?? [])
  }
  read(q, [])
  for (let grew = true; grew; ) {
    grew = false
    for (const [from, to] of ties) {
      if (keyed.has(from) && !keyed.has(to)) {
        keyed.add(to)
        grew = true
      }
    }
  }
  const query = [...keyed, ...shown].find((id) => !nodes[id].table)
  if (query !== undefined) {
    return `${nodes[query].alias || 'a subquery'}, a query and not a table, whose rows may mix before its digest is compared: read the tables it reads in the arm itself`
  }
  const loose = shown.find((id) => !keyed.has(id))
  return loose === undefined ? null : `${nodes[loose].alias}, which its digest does not key`
}

// The SECURITY DEFINER functions of a feat or a graft that return rows
// and are not declared, or whose declaration their query does not keep
// (architecture/graft-placement.md, "Reading"). Such a function reads as its owner, past
// every policy, so it is declared in its comment:
//   'audience: shared by <columns>: why', or 'audience: shared: why'
//     it sums, showing outside a sum no column that says whose a row is
//     nor a personal one, grouped by none, each column it names one it
//     returns or takes; or it filters, each arm of its query keeping in
//     its WHERE a test of a known pattern (`pattern`, as a definer);
//   'audience: keyed by <argument>: why'
//     it matches its rows by that argument's digest, a secret its caller
//     holds, as an invitation's link does: each arm of its query compares
//     in its WHERE a column of a table it reads with sha256(<argument>),
//     never the digest with itself, an expression or another argument,
//     and shows only that table's columns or those of a table an
//     equality of their columns joins to it, never a query's (`unkeyed`).
// What it shows it shows through a `*`, a WITH query and a subquery in
// its FROM, read down to their tables (`lineage`).
export function definers(found) {
  const out = []
  const personal = (c) => found.personal?.includes(c) || found.carried?.has(c)
  for (const f of found.functions?.values() ?? []) {
    if (!f.definer || !f.rows) {
      continue
    }
    const m = (f.comment ?? '').match(/^audience: (shared|keyed)(?: by ([^:]+))?: \S/)
    if (!m) {
      out.push(`${f.path}: ${f.name} runs as its owner and returns rows, past every policy: make it SECURITY INVOKER, or comment it 'audience: shared by <columns>: why' or 'audience: keyed by <argument>: why' (architecture/graft-placement.md, "Reading")`)
      continue
    }
    const [, kind, by] = m
    const named = (by ?? '').split(',').map((c) => c.trim()).filter(Boolean)
    let tree = null
    try {
      tree = typeof f.body === 'string' && f.lang === 'sql' ? found.parse(f.body) : f.lang === 'sql' ? f.body : null
    } catch {
      tree = null
    }
    const query = [...(tree?.stmts ?? [])].reverse().find((x) => x.stmt.SelectStmt)?.stmt.SelectStmt
    if (!query) {
      out.push(`${f.path}: ${f.name} is declared ${kind}, but returns no query the check reads: write it LANGUAGE sql`)
      continue
    }
    const arms = (q) => (q?.op && q.op !== 'SETOP_NONE' ? [...arms(q.larg), ...arms(q.rarg)] : [q])
    const conjuncts = (q) => (q.whereClause?.BoolExpr?.boolop === 'AND_EXPR' ? q.whereClause.BoolExpr.args : q.whereClause ? [q.whereClause] : [])
    if (kind === 'keyed') {
      const key = named.length === 1 && f.takes.includes(named[0]) ? named[0] : null
      const digest = (n) => {
        const c = n?.FuncCall
        return c && ['sha256', 'digest'].includes(strings(c.funcname).at(-1)) && strings(c.args?.[0]?.ColumnRef?.fields).at(-1) === key
      }
      // A column of what the arm reads, never an argument by its name or
      // by the function's.
      const column = (n, resolve) => {
        const p = strings(n?.ColumnRef?.fields)
        const argument = p.length === 1 ? f.takes.includes(p[0]) : p.at(-2) === f.name.split('.').at(-1)
        return p.length > 0 && !n.ColumnRef.fields.at(-1).A_Star && !argument && resolve(n.ColumnRef).length > 0
      }
      const matched = (q, resolve) =>
        conjuncts(q).some((t) => {
          const e = t.A_Expr
          return e?.kind === 'AEXPR_OP' && strings(e.name).join() === '=' && ((digest(e.lexpr) && column(e.rexpr, resolve)) || (digest(e.rexpr) && column(e.lexpr, resolve)))
        })
      const read = lineage(query, found)
      if (!key) {
        out.push(`${f.path}: ${f.name} is declared keyed by ${by ?? 'nothing'}, which is not one argument it takes`)
      } else if (!arms(query).every((q, i) => matched(q, read[i].resolve))) {
        out.push(`${f.path}: ${f.name} is declared keyed by ${key}, but compares no column of its rows with its digest: compare a column of a table it reads with sha256(${key}) in its WHERE`)
      } else {
        for (const q of arms(query)) {
          const loose = unkeyed(q, found, column, digest)
          if (loose) {
            out.push(`${f.path}: ${f.name} is declared keyed by ${key}, but shows ${loose}: compare a column of each table it shows with sha256(${key}), or join it to the table that does by an equality of their columns in its WHERE or its ON (architecture/graft-placement.md, "Reading")`)
            break
          }
        }
      }
      continue
    }
    for (const c of named.filter((c) => !f.returns.includes(c) && !f.takes.includes(c))) {
      out.push(`${f.path}: ${f.name} is declared shared by ${c}, which it neither returns nor takes`)
    }
    if (arms(query).every((q) => conjuncts(q).some((t) => pattern(t, f.scope, found, true)))) {
      continue
    }
    const read = lineage(query, found)
    for (const [i, q] of arms(query).entries()) {
      const whose = [
        ...read[i].columns.flatMap((c) => c.cols),
        ...(q.groupClause ?? []).flatMap((g) => refs(g)).flatMap(read[i].resolve),
      ].find((c) => found.readers?.has(c) || personal(c))
      if (whose) {
        out.push(`${f.path}: ${f.name} is declared shared, but shows ${whose}, which says whose a row is or is personal, outside a sum: sum it, or keep only the rows its reader reads by a test of a known pattern in its WHERE, (SELECT circle.whole()) for cella.sees (architecture/graft-placement.md, "Reading")`)
        break
      }
    }
  }
  return out
}

// Whether a view's options make it read as its reader: WITH
// (security_invoker = true), or the option bare.
function invoker(options) {
  const arg = (options ?? []).find((d) => d.DefElem?.defname === 'security_invoker')?.DefElem.arg
  if (!(options ?? []).some((d) => d.DefElem?.defname === 'security_invoker')) {
    return false
  }
  const v = arg?.Boolean?.boolval ?? arg?.String?.sval ?? arg?.Integer?.ival ?? arg?.A_Const?.boolval?.boolval ?? true
  return v === true || v === 1 || ['true', 'on', 'yes', '1'].includes(String(v).toLowerCase())
}

// The views of a feat's, a graft's or a core's migrations that read as
// their owner, past every row-level policy, and are not declared shared,
// or whose declaration their query does not keep (architecture/sql.md,
// "SQL"). A view
// reads as its reader, WITH (security_invoker = true), unless its comment
// declares it shared, 'audience: shared by <columns>: why' or 'audience:
// shared: why', and then each arm of its query keeps its rows by its
// reader's test in its WHERE (`pattern`), a share that needs the whole to
// divide; or it sums, by exactly the columns it names and no finer, or
// shows the rows of a view that sums so, as a contract's shared view
// does (`shared`), and shows outside a sum, and groups by, no column that
// says whose a row is nor a personal one, read through a `*`, a WITH
// query and a subquery in its FROM (`lineage`). Whether its grouping is a
// record's own key, so that each sum is one record's, the check cannot
// see: such a view reads as its reader, and review reads it.
export function unshared(found) {
  const out = []
  const personal = (c) => found.personal?.includes(c) || found.carried?.has(c)
  const conjuncts = (q) => (q.whereClause?.BoolExpr?.boolop === 'AND_EXPR' ? q.whereClause.BoolExpr.args : q.whereClause ? [q.whereClause] : [])
  for (const v of found.views?.values() ?? []) {
    if (v.invoker) {
      continue
    }
    // A guard query reads as its owner, the whole a guard judges, and
    // only cella_guards may read it (`joined`).
    if (GUARD_QUERY.test(v.comment ?? '')) {
      continue
    }
    if (/^query: /.test(v.comment ?? '')) {
      out.push(`${v.path}: ${v.name} is a query and reads as its owner, past every row-level policy: a query reads as its reader, WITH (security_invoker = true) (architecture/package.md, "Queries in SQL")`)
      continue
    }
    const aud =/^audience: shared(?: by [^:]+)?: \S/.test(v.comment ?? '') ? audience(v.comment) : null
    if (!aud || aud.scoped) {
      out.push(`${v.path}: ${v.name} reads as its owner, past every row-level policy: make it WITH (security_invoker = true), or comment it 'audience: shared by <columns>: why' where it sums the whole (architecture/sql.md, "SQL")`)
      continue
    }
    const fail = (msg) => out.push(`${v.path}: ${msg}`)
    const { view, names, selects, resolve } = shape(v.stmt)
    for (const c of aud.by.filter((c) => !names.includes(c))) {
      fail(`${view} names ${c} in its audience, which it does not show`)
    }
    if (selects.every((q) => conjuncts(q).some((t) => pattern(t, v.scope, found)))) {
      continue
    }
    shared(view, aud, names, selects, resolve, fail, found)
    const read = lineage(v.stmt.query.SelectStmt, found)
    for (const [i, q] of selects.entries()) {
      const whose = [
        ...read[i].columns.flatMap((c) => c.cols),
        ...(q.groupClause ?? []).flatMap((g) => refs(g)).flatMap(read[i].resolve),
      ].find((c) => found.readers?.has(c) || personal(c))
      if (whose) {
        fail(`${view} is declared shared, but shows or groups by ${whose}, which says whose a row is or is personal: sum over everyone, keep only the rows its reader reads by a test of a known pattern in its WHERE, or make it WITH (security_invoker = true)`)
        break
      }
    }
  }
  return out
}

// The motion feat's register of the ops that cite a motion, whose
// rows mark an op as carried by a motion, with the power a collective
// mandate of its circle grants it: the grafts that judge a cited write
// attach their guards to every op listed.
const cites = { schema: 'motion', table: 'cites' }

// The motion feat's register of the power a stance needs, which a
// motion's procedure gives the seats on its roll, and no mandate.
const stancePower = { schema: 'motion', table: 'stance_power' }

function citing(b, o, found, into = found.cites) {
  const cols = (b.cols ?? []).map((c) => c.ResTarget.name)
  for (const row of b.selectStmt?.SelectStmt?.valuesLists ?? []) {
    const vals = Object.fromEntries(row.List.items.map((v, i) => [cols[i], v.A_Const?.sval?.sval]))
    if (vals.op) {
      into.push({ op: vals.op, power: vals.power ?? null, owner: o.name })
    }
  }
}

// The motion feat's register functions, by how many arguments each takes:
// a graft registers what it brings by calling them, never by inserting
// the row (architecture/graft-placement.md, "Writes stay home"). Each call's arguments are
// literals, the last its caller's own name, so the check reads the action
// a call lists in motion.cites, and its power, as it reads a literal row.
const registerFns = { 'motion.register_carries': 5, 'motion.register_cite': 3, 'motion.register_cite_guard': 2, 'motion.register_put': 2, 'motion.register_ask_guard': 2, 'motion.register_stance': 2 }

function registersBy(call, o, fail, found) {
  const f = strings(call.funcname).join('.')
  if (f === 'cella.lets_follow') {
    follows(call, o, fail, found)
    return
  }
  if (f === 'cella.lets_fold') {
    folds(call, o, fail, found)
    return
  }
  if (f === 'circle_person.register_binding') {
    registersEnd(call, o, fail, found)
    return
  }
  if (f === 'circle_person.register_owning' || f === 'circle.register_rootward' || f === 'circle.lets_own' || f === 'circle.lets_actor_own') {
    registersOwning(f, call, o, fail, found)
    return
  }
  if (f === 'circle_person.register_unbound') {
    registersMember(call, o, fail, found)
    return
  }
  if (f === 'cella.lets_refer' || f === 'cella.lets_ref') {
    refers(f, call, o, fail)
    return
  }
  if (f === 'cella.lets_socket' || f === 'blob.lets_attach' || f === 'field.lets_fields') {
    sockets(f, call, o, fail, found)
    return
  }
  if (!registerFns[f]) {
    return
  }
  const args = (call.args ?? []).map((a) => a.A_Const?.sval?.sval)
  if (args.length !== registerFns[f] || args.includes(undefined)) {
    fail(`calls ${f} with an argument that is no literal string, which the check cannot see`)
    return
  }
  if (args.at(-1) !== o.name) {
    fail(`registers by ${f} as ${args.at(-1)}, not as itself, ${o.name}`)
  }
  if (f === 'motion.register_cite') {
    found.cites.push({ op: args[0], power: args[1], owner: o.name })
  }
  if (f === 'motion.register_put') {
    found.puts?.push({ op: args[0], owner: o.name })
  }
  // A guard motion's register functions attach to the ops listed, for
  // the ends it binds (`tools/flows.mjs`).
  if (f === 'motion.register_ask_guard') {
    found.asks?.push({ fn: args[0], owner: o.name })
  }
  if (f === 'motion.register_cite_guard') {
    found.covers?.push({ fn: args[0], owner: o.name })
  }
  if (f === 'motion.register_stance') {
    found.stances.push({ op: args[0], power: 'vote', owner: o.name })
  }
}

// `cella.lets_follow(cause, op, owner[, required])`: which op a slice's
// reaction writes as an effect of which, registered under its own name,
// each argument a literal, so feat-check sees every `on` registered.
function follows(call, o, fail, found) {
  const args = call.args ?? []
  const [cause, op, owner] = args.slice(0, 3).map((a) => a.A_Const?.sval?.sval)
  const required = args[3]?.A_Const?.boolval
  if (args.length < 3 || args.length > 4 || [cause, op, owner].includes(undefined) || (args.length === 4 && !required)) {
    fail('calls cella.lets_follow with an argument that is no literal, which the check cannot see')
    return
  }
  if (owner !== o.name) {
    fail(`registers by cella.lets_follow as ${owner}, not as itself, ${o.name}`)
  }
  found.follows.push({ cause, op, owner: o.name, required: required?.boolval === true })
}

// `cella.lets_refer(kind, owner)` and `cella.lets_ref(kind, role, label,
// owner[, carried])`: a kind of record a slice keeps and a role its
// records store Refs in, declared under its own name, each argument a
// literal, so the reference index ties a role to the slice whose writes
// store it, and how a carried record's Refs in it are read, by a function
// in its own schema (architecture/feats.md, "References").
function refers(f, call, o, fail) {
  const args = (call.args ?? []).map((a) => a.A_Const?.sval?.sval)
  const arity = f === 'cella.lets_ref' ? [4, 5] : [2]
  if (!arity.includes(args.length) || args.includes(undefined)) {
    fail(`calls ${f} with an argument that is no literal string, which the check cannot see`)
    return
  }
  const name = o.name ?? o.lib
  const owner = args[arity[0] - 1]
  if (owner !== name) {
    fail(`registers by ${f} as ${owner}, not as itself, ${name}`)
  }
  if (args.length === 5 && args[4].split('.')[0] !== schemaOf(name)) {
    fail(`reads the carried Refs of ${args[0]} in the role ${args[1]} by ${args[4]}: a reading is a function in its owner's own schema, ${schemaOf(name)}`)
  }
}

// `cella.lets_socket(socket, op, owner)`: a socket a core feat offers
// every record and the command of its own writing through it; and
// `blob.lets_attach(kind, power, class, holder, owner)`: the attachments
// socket plugged for a kind of record by the feat keeping it, naming a
// power of its own and how a record is found, by a function in its own
// schema (architecture/plugins.md, "Attachments"); and `field.lets_fields(kind,
// types, power, holder, owner)`, the field socket plugged the same way,
// its types an `ARRAY[…]` of literal words (architecture/plugins.md, "Custom
// fields"). Each argument is a literal, so feat-check sees every socket's
// command and every plug.
function sockets(f, call, o, fail, found) {
  const words = (a) => {
    const elements = a.A_ArrayExpr?.elements?.map((e) => e.A_Const?.sval?.sval)
    return elements?.length && !elements.includes(undefined) ? elements : undefined
  }
  const raw = call.args ?? []
  const types = f === 'field.lets_fields' ? words(raw[1] ?? {}) : undefined
  const args = raw.map((a, i) => (f === 'field.lets_fields' && i === 1 ? types && '' : a.A_Const?.sval?.sval))
  const arity = { 'cella.lets_socket': 3, 'blob.lets_attach': 5, 'field.lets_fields': 5 }[f]
  if (args.length !== arity || args.includes(undefined)) {
    fail(`calls ${f} with an argument that is no literal string, which the check cannot see`)
    return
  }
  const name = o.name ?? o.lib
  const owner = args.at(-1)
  if (owner !== name) {
    fail(`registers by ${f} as ${owner}, not as itself, ${name}`)
  }
  if (f === 'cella.lets_socket') {
    ;(found.sockets ??= []).push({ socket: args[0], op: args[1], owner: name })
    return
  }
  if (f === 'field.lets_fields') {
    if (args[3].split('.')[0] !== schemaOf(name)) {
      fail(`finds its ${args[0]} for the field socket by ${args[3]}: a holder is a function in its owner's own schema, ${schemaOf(name)}`)
    }
    ;(found.fieldPlugs ??= []).push({ kind: args[0], types, power: args[2], owner: name, at: found.at })
    return
  }
  if (args[3].split('.')[0] !== schemaOf(name)) {
    fail(`finds its ${args[0]} for the attachments socket by ${args[3]}: a holder is a function in its owner's own schema, ${schemaOf(name)}`)
  }
  ;(found.plugs ??= []).push({ kind: args[0], power: args[1], class: args[2], owner: name, at: found.at })
}

// `cella.lets_fold(op, version, fn, owner)`: how an action's entry
// applies to the state of the slice registering it, under its own name,
// by a function in its own schema, each argument a literal, so feat-check
// sees every action's fold (architecture/commands.md, "Folds").
function folds(call, o, fail, found) {
  const args = call.args ?? []
  const [op, fn, owner] = [args[0], args[2], args[3]].map((a) => a?.A_Const?.sval?.sval)
  const version = args[1]?.A_Const?.ival?.ival
  if (args.length !== 4 || [op, fn, owner, version].includes(undefined)) {
    fail('calls cella.lets_fold with an argument that is no literal, which the check cannot see')
    return
  }
  // A core library registers as itself, by its schema's name.
  const name = o.name ?? o.lib
  if (!name) {
    fail('registers a fold from the app core outside a library, whose schema no fold is in')
    return
  }
  if (owner !== name) {
    fail(`registers by cella.lets_fold as ${owner}, not as itself, ${name}`)
  }
  if (fn.split('.')[0] !== schemaOf(name)) {
    fail(`registers the fold ${fn} of ${op}: a fold is a function in its owner's own schema, ${schemaOf(name)}`)
  }
  ;(found.folds ??= []).push({ op, version, fn, owner: name })
}

// `circle_person.register_binding(op, member, fn, power, owner[, kind])`:
// an end an op binds past the record it writes, registered by a graft
// under its own name, by a function in its own schema, each argument a
// literal, the end's kind among them where it names one, so the check
// sees every op's ends (architecture/grafts.md, "Permission
// propagation").
function registersEnd(call, o, fail, found) {
  const args = (call.args ?? []).map((a) => a?.A_Const?.sval?.sval)
  if (args.length < 5 || args.length > 6 || args.includes(undefined)) {
    fail('calls circle_person.register_binding with an argument that is no literal string, which the check cannot see')
    return
  }
  const [op, , fn, , owner] = args
  if (o.kind !== 'graft') {
    fail(`registers an end of ${op} by circle_person.register_binding: only a graft binds the records of the feats it joins`)
    return
  }
  if (owner !== o.name) {
    fail(`registers an end of ${op} by circle_person.register_binding as ${owner}, not as itself, ${o.name}`)
  }
  if (fn.split('.')[0] !== schemaOf(o.name)) {
    fail(`registers the end ${fn} of ${op}: an end is read by a function in its graft's own schema, ${schemaOf(o.name)}`)
  }
  ;(found.bindings ??= []).push({ op, member: args[1], fn, power: args[3], owner: o.name, at: found.at })
}

// `circle_person.register_owning(op, fn, owner)`: how an op on a record
// that exists reads that record's circle from the record, and
// `circle.register_rootward(op, owner)`: an op whose record is the root's
// by design, each registered under its owner's own name, its op a literal
// or each word of the `unnest(ARRAY[…])` its SELECT reads it from, so
// `cella check flows` sees how every op's circle is judged
// (architecture/grafts.md, "Permission propagation"); and
// `circle.lets_own(op, fn, owner)`: whose record an op's payload
// concerns, read alike, and `circle.lets_actor_own(op, owner)`: an op whose
// record is its actor's own, its feat's guard holding it, so the feat
// check sees which ops a mandate scoped `holder` can cover
// (architecture/commands.md, "Every power from a mandate").
function registersOwning(f, call, o, fail, found) {
  const args = call.args ?? []
  const literal = (a) => a?.A_Const?.sval?.sval
  const alias = (args[0]?.ColumnRef?.fields ?? []).map((x) => x.String?.sval)
  const ops = literal(args[0]) !== undefined ? [literal(args[0])] : alias.length === 1 ? found.unnested?.get(alias[0]) : undefined
  const rest = args.slice(1).map(literal)
  if (args.length !== (f === 'circle.register_rootward' || f === 'circle.lets_actor_own' ? 2 : 3) || !ops || rest.includes(undefined)) {
    fail(`calls ${f} with an argument that is neither a literal string nor a word of the unnest(ARRAY[…]) it selects from, which the check cannot see`)
    return
  }
  const name = o.name ?? o.lib
  if (rest.at(-1) !== name) {
    fail(`registers by ${f} as ${rest.at(-1)}, not as itself, ${name}`)
  }
  for (const op of ops) {
    if (f === 'circle.register_rootward') {
      ;(found.rootward ??= []).push({ op, owner: name, at: found.at })
    } else if (f === 'circle.lets_own') {
      ;(found.own ??= []).push({ op, fn: rest[0], owner: name, at: found.at })
    } else if (f === 'circle.lets_actor_own') {
      ;(found.actors ??= []).push({ op, owner: name, at: found.at })
    } else {
      ;(found.owning ??= []).push({ op, fn: rest[0], owner: name, at: found.at })
    }
  }
}

// The words an `unnest(ARRAY['a', …]) AS x` in a SELECT's FROM gives its
// alias, by the alias: `SELECT f(x, …) FROM unnest(ARRAY[…]) AS x` calls
// `f` once for each word.
function unnested(select) {
  const out = new Map()
  for (const r of (select.fromClause ?? []).map((f) => f.RangeFunction).filter(Boolean)) {
    const call = r.functions?.[0]?.List?.items?.[0]?.FuncCall
    const words = call && strings(call.funcname).at(-1) === 'unnest' ? call.args?.[0]?.A_ArrayExpr?.elements?.map((e) => e.A_Const?.sval?.sval) : undefined
    if (r.alias?.aliasname && words && !words.includes(undefined)) {
      out.set(r.alias.aliasname, words)
    }
  }
  return out
}

// `circle_person.register_unbound(op, member, owner)`: a payload member
// of an op naming a member of the org, which is no end, declared by a
// graft under its own name, each argument a literal, so the check sees
// every op that binds only a member (architecture/grafts.md, "Permission
// propagation").
function registersMember(call, o, fail, found) {
  const args = (call.args ?? []).map((a) => a?.A_Const?.sval?.sval)
  if (args.length !== 3 || args.includes(undefined)) {
    fail('calls circle_person.register_unbound with an argument that is no literal string, which the check cannot see')
    return
  }
  const [op, member, owner] = args
  if (o.kind !== 'graft') {
    fail(`declares the member ${member} of ${op} by circle_person.register_unbound: only a graft declares what the ops of the feats it joins bind`)
    return
  }
  if (owner !== o.name) {
    fail(`declares the member ${member} of ${op} by circle_person.register_unbound as ${owner}, not as itself, ${o.name}`)
  }
  ;(found.unbound ??= []).push({ op, member, owner: o.name, at: found.at })
}

// The parts of an object a statement names, `schema.object[.member]`: a
// relation's, a function's, a type's or a list of names; and its schema,
// the first of two or more, or the one name where the statement names a
// schema itself. A lone name of anything else is unqualified, null, which
// no owner's schema is.
const partsOf = (obj) =>
  obj?.RangeVar ? [obj.RangeVar.schemaname, obj.RangeVar.relname].filter(Boolean)
  : obj?.ObjectWithArgs ? strings(obj.ObjectWithArgs.objname)
  : obj?.TypeName ? strings(obj.TypeName.names)
  : obj?.List ? strings(obj.List.items)
  : obj?.String ? [obj.String.sval]
  : []
const schemaIn = (parts, objtype) => (objtype === 'OBJECT_SCHEMA' || parts.length > 1 ? parts[0] ?? null : null)

// The statements the SQL check reads, each refused or taken by the rules
// above; any other a slice's or a core library's SQL holds is refused, so
// a form the check does not know never passes unread. A node's core also
// makes event triggers and grants roles, as core's circles do; the
// notary's SQL is exempt.
const KNOWN = new Set([
  'CreateSchemaStmt', 'CreateStmt', 'CreateSeqStmt', 'AlterSeqStmt', 'ViewStmt', 'IndexStmt', 'AlterTableStmt',
  'CommentStmt', 'CreateFunctionStmt', 'AlterFunctionStmt', 'CreatePolicyStmt', 'AlterPolicyStmt',
  'CompositeTypeStmt', 'CreateEnumStmt', 'AlterEnumStmt', 'AlterTypeStmt', 'DefineStmt', 'CreateDomainStmt', 'AlterDomainStmt',
  'RenameStmt', 'AlterObjectSchemaStmt', 'AlterOwnerStmt', 'DropStmt', 'GrantStmt', 'CreateTrigStmt',
  'VariableSetStmt', 'DoStmt', 'SelectStmt', 'InsertStmt', 'UpdateStmt', 'DeleteStmt', 'MergeStmt', 'TruncateStmt', 'CopyStmt', 'CallStmt',
])
const CORED = new Set(['CreateEventTrigStmt', 'GrantRoleStmt'])

function statement(type, b, o, s, fail, owned, named, found) {
  if (!privileged(o) && !KNOWN.has(type) && !(o.kind === 'core' && CORED.has(type))) {
    fail(`holds a ${type.replace(/Stmt$/, '')} statement, which the SQL check does not read: write what it does by a form the check knows, or teach the check to read it (tools/sql-check.mjs)`)
    return
  }
  switch (type) {
    case 'CreateSchemaStmt':
      owned(b.schemaname, `creates the schema ${b.schemaname}`)
      break
    case 'CreateStmt':
      owned(b.relation.schemaname, `creates ${named(b.relation)}`)
      // Every table's columns, core's among them, for a `*` that reads it.
      ;(found.relations ??= new Map()).set(named(b.relation), { names: (b.tableElts ?? []).map((d) => d.ColumnDef?.colname).filter(Boolean), circled: circled(b.tableElts) })
      priced(b.relation, b.tableElts, found.at, found)
      if (o.kind !== 'core') {
        columns(b.relation, b.tableElts, found.at, found)
        // A partition is its parent's: the parent names its circle.
        if (!b.partbound) {
          const key = named(b.relation)
          ;(found.tables ??= []).push({ key, path: found.at, owned: owning(b.tableElts), ...(o.kind === 'graft' ? { graft: o.name } : {}) })
          // A table that names its owning circle is under core's
          // row-level policy: its rows are a circle's records.
          if (owning(b.tableElts)) {
            found.owned.add(key)
            found.circles.add(`${key}.circle`)
          }
        }
      }
      walk(b, (_, n) => {
        const into = n.Constraint?.pktable
        if (n.Constraint?.contype === 'CONSTR_FOREIGN' && into?.schemaname !== b.relation.schemaname && !circleTable(into) && !granteeTable(into) && !personTable(into)) {
          fail(`${named(b.relation)} holds a foreign key into ${named(n.Constraint.pktable)}: no foreign key crosses a feat`)
        }
      })
      break
    case 'CreateSeqStmt':
      owned(b.sequence.schemaname, `creates ${named(b.sequence)}`)
      break
    case 'AlterSeqStmt':
      owned(b.sequence.schemaname, `alters ${named(b.sequence)}`)
      break
    // A rename, a move to another schema and a change of owner, of a
    // relation, a function, a type or a schema: each keeps to its own
    // schema, the one it moves to as the one it moves from, and a schema
    // renamed is no longer its name.
    case 'RenameStmt': {
      const parts = b.relation ? partsOf({ RangeVar: b.relation }) : b.renameType === 'OBJECT_SCHEMA' ? [b.subname] : partsOf(b.object)
      const what = [...parts, ...(b.relation && b.subname ? [b.subname] : [])].join('.')
      // Its own trigger on another's table, as it drops it.
      if (!(b.renameType === 'OBJECT_TRIGGER' && s.triggers?.has(what))) {
        owned(b.relation ? b.relation.schemaname ?? null : schemaIn(parts, b.renameType), `renames ${what}`)
      }
      if (b.renameType === 'OBJECT_SCHEMA') {
        owned(b.newname, `renames the schema ${b.subname} to ${b.newname}`)
      }
      break
    }
    case 'AlterObjectSchemaStmt': {
      const parts = b.relation ? partsOf({ RangeVar: b.relation }) : partsOf(b.object)
      owned(b.relation ? b.relation.schemaname ?? null : schemaIn(parts, b.objectType), `moves ${parts.join('.')}`)
      owned(b.newschema, `moves ${parts.join('.')} to ${b.newschema}`)
      break
    }
    case 'AlterOwnerStmt': {
      const parts = b.relation ? partsOf({ RangeVar: b.relation }) : partsOf(b.object)
      owned(b.relation ? b.relation.schemaname ?? null : schemaIn(parts, b.objectType), `changes the owner of ${parts.join('.')}`)
      break
    }
    case 'ViewStmt': {
      owned(b.view.schemaname, `creates ${named(b.view)}`)
      ;(found.composites ??= new Set()).add(named(b.view))
      // A view's columns, and the query a column of it shows through.
      ;(found.relations ??= new Map()).set(named(b.view), { names: shape(b).names, view: b })
      // A view over a table under row-level security hides it: it is
      // secured in turn, for a contract that reads it.
      if (read(b.query).some((t) => found.secured.has(t))) {
        found.secured.add(named(b.view))
      }
      // So is a view over a circle's records, and a view that sums keeps
      // its grain, for a shared view that shows its rows.
      if (read(b.query).some((t) => found.owned.has(t))) {
        found.owned.add(named(b.view))
      }
      const { names, selects } = shape(b)
      const grains = selects.map((q) => grouping(q, names))
      if (grains.every((g) => g.sums && !g.loose.length)) {
        found.summed.set(named(b.view), new Set(grains.flatMap((g) => g.keys)))
      }
      carry(b, found)
      // A view a slice's or a core's migrations make, beside its contract:
      // whether it reads as its reader, and its comment, which outlives a
      // CREATE OR REPLACE as the view does; the replacement's options are
      // its own.
      if (!found.at.endsWith(`/${CONTRACT}`)) {
        const view = named(b.view)
        ;(found.views ??= new Map()).set(view, { name: view, path: found.at, scope: s, stmt: b, invoker: invoker(b.options), comment: found.views.get(view)?.comment ?? null })
      }
      break
    }
    case 'IndexStmt':
    case 'AlterTableStmt':
      owned(b.relation.schemaname, `${type === 'IndexStmt' ? 'indexes' : 'alters'} ${named(b.relation)}`,
        type === 'AlterTableStmt' && (b.cmds ?? []).length > 0 && b.cmds.every((c) => ['AT_EnableRowSecurity', 'AT_ForceRowSecurity'].includes(c.AlterTableCmd?.subtype) || binds(c.AlterTableCmd)))
      // A core feat's table a core graft has bound to its owning circle is
      // secured as the circles secure a slice's table as it is made, read
      // by its circle: a contract shows its rows as it shows a slice's.
      if (type === 'AlterTableStmt' && (b.cmds ?? []).some((c) => c.AlterTableCmd?.subtype === 'AT_EnableRowSecurity') && !(s.secures?.has(b.relation.schemaname) && found.owned.has(named(b.relation)))) {
        found.secured.add(named(b.relation))
      }
      // A core feat's table a core graft binds to its owning circle holds
      // a circle's records, as one that names it as it is made.
      if (type === 'AlterTableStmt' && s.secures?.has(b.relation.schemaname) && (b.cmds ?? []).some((c) => c.AlterTableCmd?.subtype === 'AT_AddConstraint' && binds(c.AlterTableCmd))) {
        found.owned.add(named(b.relation))
        found.circles.add(`${named(b.relation)}.circle`)
      }
      if (type === 'AlterTableStmt' && o.kind !== 'core') {
        for (const c of (b.cmds ?? []).map((x) => x.AlterTableCmd?.subtype).filter((x) => ['AT_DisableRowSecurity', 'AT_NoForceRowSecurity'].includes(x))) {
          fail(`${c === 'AT_DisableRowSecurity' ? 'disables' : 'unforces'} row-level security on ${named(b.relation)}: every table a slice makes is under it, forced, as core's circles make it`)
        }
      }
      if (type === 'AlterTableStmt' && found.views?.has(named(b.relation))) {
        const v = found.views.get(named(b.relation))
        for (const c of (b.cmds ?? []).map((x) => x.AlterTableCmd)) {
          const options = (c?.def?.List?.items ?? []).filter((d) => d.DefElem?.defname === 'security_invoker')
          if (c?.subtype === 'AT_SetRelOptions' && options.length) {
            v.invoker = invoker(options)
          }
          if (c?.subtype === 'AT_ResetRelOptions' && options.length) {
            v.invoker = false
          }
        }
      }
      if (type === 'AlterTableStmt') {
        const added = (b.cmds ?? []).map((c) => c.AlterTableCmd).filter((c) => c?.subtype === 'AT_AddColumn').map((c) => c.def)
        priced(b.relation, [...added, ...(b.cmds ?? []).map((c) => c.AlterTableCmd).filter((c) => c?.subtype === 'AT_AddConstraint').map((c) => c.def)], found.at, found)
        found.relations?.get(named(b.relation))?.names.push(...added.map((d) => d?.ColumnDef?.colname).filter(Boolean))
        found.relations?.get(named(b.relation))?.circled?.push(...circled([...added, ...(b.cmds ?? []).map((c) => c.AlterTableCmd).filter((c) => c?.subtype === 'AT_AddConstraint').map((c) => c.def)]))
      }
      if (type === 'AlterTableStmt' && o.kind !== 'core') {
        const added = (b.cmds ?? []).map((c) => c.AlterTableCmd).filter((c) => c?.subtype === 'AT_AddColumn').map((c) => c.def)
        columns(b.relation, added, found.at, found)
      }
      break
    case 'CommentStmt': {
      // A comment changes what it is on, so it keeps to its own schema as
      // any other change, a core graft's on a policy of a core feat it
      // secures aside.
      const on = partsOf(b.object)
      owned(schemaIn(on, b.objtype), `comments on ${b.objtype === 'OBJECT_POLICY' ? `the policy ${on[2]} on ${on.slice(0, 2).join('.')}` : on.join('.')}`, b.objtype === 'OBJECT_POLICY')
      if (b.objtype === 'OBJECT_TABLE' && /^registry: ./.test(b.comment ?? '')) {
        ;(found.registries ??= new Set()).add(on.join('.'))
      }
      // A graft's link table declares its ends; a record of its own says
      // why it keeps its circle (`links`).
      if (b.objtype === 'OBJECT_TABLE' && /^link:/.test(b.comment ?? '')) {
        if (o.kind === 'graft') {
          ;(found.links ??= new Map()).set(on.join('.'), { path: found.at, graft: o.name, joins: s.feats, said: b.comment })
        } else {
          fail(`declares ${on.join('.')} a link: only a graft names two feats, so only a graft's table links their records (architecture/grafts.md, "Link tables")`)
        }
      }
      if (b.objtype === 'OBJECT_TABLE' && /^record: ./.test(b.comment ?? '')) {
        if (o.kind === 'graft') {
          ;(found.records ??= new Set()).add(on.join('.'))
        } else {
          fail(`comments ${on.join('.')} a record of its own: a feat's table is its record already, and only a graft says which of its tables keep records (architecture/grafts.md, "Link tables")`)
        }
      }
      if (b.objtype === 'OBJECT_POLICY' && /^shared: ./.test(b.comment ?? '')) {
        const p = found.policies?.get(on.slice(0, 2).join('.'))?.get(on[2])
        if (p) {
          p.shared = true
        }
      }
      if (b.objtype === 'OBJECT_VIEW' && found.views?.has(on.join('.'))) {
        found.views.get(on.join('.')).comment = b.comment ?? null
      }
      if (b.objtype === 'OBJECT_FUNCTION') {
        const name = on.join('.')
        const sig = signature(name, b.object?.ObjectWithArgs?.objfuncargs)
        for (const fn of [overload(found.functions, name, b.object?.ObjectWithArgs), found.callable?.get(sig)]) {
          if (fn) {
            fn.comment = b.comment ?? null
          }
        }
      }
      if (b.objtype === 'OBJECT_COLUMN' && /^not personal: ./.test(b.comment ?? '')) {
        found.impersonal.push(on.join('.'))
      }
      break
    }
    case 'CreateFunctionStmt': {
      const f = strings(b.funcname)
      owned(f.length > 1 ? f[0] : null, `creates ${f.join('.')}`)
      if (o.kind !== 'core') {
        made(b, f.join('.'), signature(f.join('.'), b.parameters), s, found)
      }
      callable(b, f.join('.'), signature(f.join('.'), b.parameters), found)
      for (const o2 of b.options ?? []) {
        const set = o2.DefElem.defname === 'set' ? o2.DefElem.arg.VariableSetStmt : null
        if (set?.name === 'search_path') {
          for (const v of set.args ?? []) {
            if (!catalog.has(v.A_Const?.sval?.sval)) {
              fail(`${f.join('.')} sets search_path to ${v.A_Const?.sval?.sval}: only the catalog, and every name qualified`)
            }
          }
        }
      }
      break
    }
    case 'CreatePolicyStmt':
      owned(b.table.schemaname, `creates the policy ${b.policy_name} on ${named(b.table)}`, true)
      if (o.kind !== 'core') {
        policy(b, s, found)
      }
      for (const col of readers(b.qual)) {
        found.readers.add(`${named(b.table)}.${col}`)
      }
      // A row whose column is null is every reader's: `holder IS NULL OR …`.
      walk(b.qual, (key, n) => {
        if (key === 'NullTest' && n.nulltesttype === 'IS_NULL' && n.arg?.ColumnRef) {
          found.open.add(`${named(b.table)}.${strings(n.arg.ColumnRef.fields).at(-1)}`)
        }
      })
      break
    case 'AlterPolicyStmt':
      owned(b.table.schemaname, `alters the policy ${b.policy_name} on ${named(b.table)}`, true)
      if (o.kind !== 'core' && b.qual) {
        const p = found.policies?.get(named(b.table))?.get(b.policy_name)
        if (p) {
          p.known = pattern(b.qual, s, found, false, b.table)
        }
      }
      break
    case 'AlterFunctionStmt': {
      const f = strings(b.func?.objname)
      owned(f.length > 1 ? f[0] : null, `alters ${f.join('.')}`)
      for (const a of b.actions ?? []) {
        const fn = overload(found.functions, f.join('.'), b.func)
        for (const g of [fn, found.callable?.get(signature(f.join('.'), b.func?.objfuncargs))]) {
          if (a.DefElem.defname === 'security' && g) {
            g.definer = a.DefElem.arg?.Boolean?.boolval === true
          }
        }
        const set = a.DefElem.defname === 'set' ? a.DefElem.arg.VariableSetStmt : null
        if (set?.name === 'search_path' && (set.args ?? []).some((v) => !catalog.has(v.A_Const?.sval?.sval))) {
          fail(`${f.join('.')} sets search_path beyond the catalog: only the catalog, and every name qualified`)
        }
      }
      break
    }
    case 'CompositeTypeStmt':
      owned(b.typevar.schemaname, `creates the type ${named(b.typevar)}`)
      ;(found.composites ??= new Set()).add(named(b.typevar))
      break
    case 'CreateEnumStmt':
    case 'DefineStmt':
    case 'CreateDomainStmt': {
      const parts = strings(b.domainname ?? b.typeName ?? b.defnames)
      owned(parts.length > 1 ? parts[0] : null, `creates ${parts.join('.')}`)
      break
    }
    case 'AlterEnumStmt':
    case 'AlterTypeStmt':
    case 'AlterDomainStmt': {
      const parts = strings(b.typeName)
      owned(parts.length > 1 ? parts[0] : null, `alters ${parts.join('.')}`)
      break
    }
    case 'DropStmt':
      // The notary changes by its extension's upgrade, never by a drop,
      // which takes the log, its receipts and the vault with it.
      if (b.removeType === 'OBJECT_EXTENSION' && (b.objects ?? []).some((obj) => obj.String?.sval === 'cella')) {
        fail('drops the cella extension: the notary changes by its upgrade, ALTER EXTENSION cella UPDATE, never by a drop')
      }
      for (const obj of b.objects ?? []) {
        const parts = partsOf(obj)
        // Its own trigger on another's table, which it drops to stop
        // writing there.
        if (b.removeType === 'OBJECT_TRIGGER' && s.triggers?.has(parts.join('.'))) {
          continue
        }
        owned(schemaIn(parts, b.removeType), `drops ${parts.join('.')}`)
        if (b.removeType === 'OBJECT_FUNCTION') {
          const name = parts.join('.')
          found.functions?.delete(overload(found.functions, name, obj.ObjectWithArgs)?.sig)
          if (obj.ObjectWithArgs?.args_unspecified) {
            const named = [...(found.callable?.values() ?? [])].filter((fn) => fn.name === name)
            if (named.length > 1) {
              fail(`drops ${name}, naming no arguments: ${name} is overloaded, which Postgres refuses as ambiguous`)
            } else if (named.length === 1) {
              found.callable.delete(named[0].sig)
            }
          } else {
            found.callable?.delete(signature(name, obj.ObjectWithArgs?.objfuncargs))
          }
        }
        if (b.removeType === 'OBJECT_POLICY' && o.kind !== 'core') {
          const table = parts.slice(0, 2).join('.')
          found.policies?.get(table)?.delete(parts[2])
          if (parts[2] === 'circle') {
            ;(found.uncircled ??= new Set()).add(table)
          }
        }
      }
      break
    case 'GrantStmt':
      if ((b.grantees ?? []).some((g) => g.RoleSpec?.rolename === 'cella_analytics')) {
        fail(`${b.is_grant ? 'grants' : 'revokes'} to cella_analytics: cella migrate grants it the views each slice's analytics.sql publishes, and nothing else`)
      }
      // On whatever it names, a type, a domain or a language as a table:
      // only in its own schema.
      for (const obj of b.objects ?? []) {
        const schema = b.targtype === 'ACL_TARGET_ALL_IN_SCHEMA' ? obj.String?.sval ?? null : schemaIn(partsOf(obj), b.objtype)
        owned(schema, `${b.is_grant ? 'grants' : 'revokes'} on ${schema ?? partsOf(obj).join('.')}`)
      }
      if (['OBJECT_FUNCTION', 'OBJECT_ROUTINE', 'OBJECT_PROCEDURE'].includes(b.objtype) && ['ACL_TARGET_OBJECT', 'ACL_TARGET_ALL_IN_SCHEMA'].includes(b.targtype)) {
        granted(b, found, fail)
      }
      // Whom a relation is granted to or revoked from, in order, a schema's
      // all with the views made before it, for a guard query's grants
      // (`joined`).
      if (b.objtype === 'OBJECT_TABLE' && !(!b.is_grant && b.grant_option)) {
        const roles = (b.grantees ?? []).map((g) => (g.RoleSpec?.roletype === 'ROLESPEC_PUBLIC' ? 'PUBLIC' : g.RoleSpec?.rolename)).filter(Boolean)
        const select = !b.privileges || b.privileges.some((p) => p.AccessPriv?.priv_name === 'select')
        const grant = { path: found.at, grant: b.is_grant === true, select, roles }
        for (const obj of b.objects ?? []) {
          if (obj.RangeVar) {
            found.grants?.push({ ...grant, on: named(obj.RangeVar) })
          } else if (obj.String?.sval && b.targtype === 'ACL_TARGET_ALL_IN_SCHEMA') {
            found.grants?.push({ ...grant, schema: obj.String.sval, made: new Set(found.views?.keys() ?? []) })
          }
        }
      }
      break
    case 'VariableSetStmt':
      if (b.name === 'search_path' && o.kind !== 'core') {
        fail('sets search_path: every name is qualified instead')
      }
      break
    case 'DoStmt':
      if (o.kind !== 'core') {
        fail('holds a DO block, which the SQL check cannot see into; write a function')
      }
      break
    case 'InsertStmt':
      if (b.relation.schemaname === cites.schema && b.relation.relname === cites.table) {
        citing(b, o, found)
      }
      if (b.relation.schemaname === stancePower.schema && b.relation.relname === stancePower.table) {
        citing(b, o, found, (found.stances ??= []))
      }
    // falls through
    case 'UpdateStmt':
    case 'DeleteStmt':
      if (b.relation.schemaname === 'cella' && privileged(o)) {
        // The notary makes cella.* and writes the log.
      } else if (b.relation.schemaname === 'cella' && o.kind === 'core') {
        if (type !== 'InsertStmt' || !registries.has(b.relation.relname)) {
          fail(`writes ${named(b.relation)}: a core library writes cella.* only to register its guards, its powers, its personal columns or who reads; only the notary writes the log`)
        } else if (b.relation.relname === 'importer' && o.lib !== 'circle') {
          fail(`registers the importer: only core's circles, which hold mandates, say which batch mandate names an import key, not ${o.kind} ${o.name}`)
        } else {
          collects(b, o.lib, found, fail)
        }
      } else if (b.relation.schemaname === 'cella') {
        if (type !== 'InsertStmt' || !registries.has(b.relation.relname)) {
          fail(`writes ${named(b.relation)}: a ${o.kind} writes cella.* only to register its guards, its powers, its personal columns, the keyring or who reads`)
        } else if (b.relation.relname === 'keyring' && o.kind !== 'feat') {
          fail(`registers the keyring: only a feat resolves device keys, not ${o.kind} ${o.name}`)
        } else if (b.relation.relname === 'importer') {
          fail(`registers the importer: only core's circles, which hold mandates, say which batch mandate names an import key, not ${o.kind} ${o.name}`)
        } else if (b.relation.relname === 'reach' && o.kind !== 'graft') {
          fail(`registers cella.reach: only a graft opens a feat's rows to more readers, not ${o.kind} ${o.name}`)
        } else {
          registers(b, o, s, fail, found)
        }
      }
      break
  }
}

// What a core library registers, under its own name: the powers its ops
// need and the guards on them, for feat-check to compare with its
// commands.ts as it does a slice's.
// A guard on an op it does not name, registered by a query or a trigger,
// is one of the circles' three generic guards alone, two attaching to
// every op with a power and one to every command; any other is refused,
// since feat-check could not see it.
function collects(b, lib, found, fail) {
  const cols = (b.cols ?? []).map((c) => c.ResTarget.name)
  const literal = (v) => (v.A_Const?.isnull ? null : (v.A_Const ?? v.TypeCast?.arg?.A_Const)?.sval?.sval)
  const select = b.selectStmt?.SelectStmt
  const rows = select?.valuesLists
    ? select.valuesLists.map((row) => Object.fromEntries(row.List.items.map((v, i) => [cols[i], literal(v)])))
    : [Object.fromEntries((select?.targetList ?? []).map((t, i) => [cols[i], literal(t.ResTarget.val)]))]
  for (const vals of rows) {
    if (b.relation.relname === 'power' && vals.op) {
      found.powers.push({ op: vals.op, power: vals.power ?? null, amount: vals.amount ?? null, owner: lib })
    }
    if (b.relation.relname === 'guard' && vals.op && select?.valuesLists) {
      found.guards.push({ op: vals.op, fn: vals.fn ?? null, owner: lib })
    } else if (b.relation.relname === 'guard' && !(Object.hasOwn(generic, lib) && generic[lib].includes(vals.fn))) {
      fail(`registers a guard by a query or on an op it does not name: only the circles' generic guards (${Object.values(generic).flat().join(', ')}) attach so; name each op in literal rows`)
    }
  }
}

// The circles' generic guards, each by the core library attaching it:
// circle.attach to every op with a power (circle/server/drivers/pg/014-enabled.sql);
// circle-person's registrations and their triggers, `empowered` to every
// op with a power and `human` to every command with a fold
// (circle-person/server/drivers/pg/002-authority.sql); and circle-person's
// `hosted` on every socket's command, by its registration and its trigger
// (circle-person/server/drivers/pg/003-hosted.sql).
const generic = {
  circle: ['circle.enabling(jsonb)'],
  'circle-person': ['circle_person.empowered(jsonb)', 'circle_person.hosted(jsonb)', 'circle_person.human(jsonb)'],
}

// A registration under its owner's name: a guard on an op of a feat it may
// see; a power only on an op of its own. Literal power rows are collected
// for feat-check to compare with commands.ts.
function registers(b, o, s, fail, found) {
  const what = b.relation.relname
  // A guard is registered as literal rows, which the checks read; a query
  // is the motion feat's alone, inside the register functions whose
  // literal calls the check reads (`registerFns`).
  if (what === 'guard' && !b.selectStmt?.SelectStmt?.valuesLists && !(o.kind === 'feat' && o.name === 'motion')) {
    fail(`registers a guard by a query, which the checks cannot read; register it as literal rows, or by motion's register functions`)
  }
  const cols = (b.cols ?? []).map((c) => c.ResTarget.name)
  const literal = (v) => (v.A_Const?.isnull ? null : v.A_Const?.sval?.sval)
  for (const row of b.selectStmt?.SelectStmt?.valuesLists ?? []) {
    const vals = Object.fromEntries(row.List.items.map((v, i) => [cols[i], literal(v)]))
    const feat = vals.op?.split(':')[0]
    if (what === 'guard' && !vals.op && !(o.kind === 'feat' && o.name === 'motion')) {
      fail(`registers a guard whose op is no literal string, which the checks cannot read`)
    }
    if (what === 'guard' && vals.op && !s.ops.includes(feat)) {
      fail(`registers a guard on ${vals.op}, an op of ${feat}, which ${o.name} neither joins nor builds on`)
    }
    if (what === 'power' && feat !== o.name) {
      fail(`registers a power on ${vals.op}, an op of ${feat}: only ${feat} names what its ops need`)
    }
    if (vals.owner !== undefined && vals.owner !== o.name) {
      fail(`registers a ${what} as ${vals.owner}, not as itself, ${o.name}`)
    }
    if (what === 'guard' && vals.op) {
      found.guards.push({ op: vals.op, fn: vals.fn ?? null, owner: o.name })
    }
    if (what === 'power' && vals.op) {
      found.powers.push({ op: vals.op, power: vals.power ?? null, amount: vals.amount ?? null, owner: o.name, ...(o.kind === 'graft' ? { graft: true, path: found.at } : {}) })
    }
    if ((what === 'reading' || what === 'reach') && !s.feats.includes(vals.what)) {
      fail(`registers who reads ${vals.what}: a ${o.kind} says who reads only ${s.feats.join(', ')}`)
    }
    if (what === 'personal') {
      if (vals.schema !== s.own) {
        fail(`registers ${vals.schema}.${vals.tab}.${vals.col} as personal: a ${o.kind} registers only its own schema's columns`)
      }
      found.personal.push(`${vals.schema}.${vals.tab}.${vals.col}`)
    }
  }
  if (what === 'personal' && !b.selectStmt?.SelectStmt?.valuesLists) {
    fail('registers personal columns from a query: each is a literal row, so feat-check can see it')
  }
  if (['reading', 'reach', 'authority'].includes(what) && !b.selectStmt?.SelectStmt?.valuesLists) {
    fail(`registers cella.${what} from a query: each is a literal row, so the check can see it`)
  }
  if (what === 'power' && !b.selectStmt?.SelectStmt?.valuesLists) {
    fail('registers powers from a query: a power is a literal row, so feat-check can compare it with commands.ts')
  }
}

// The views a slice declares as published queries, each `view:
// '<schema>.<view>', published: true` in a source of its server layer,
// `server/api/` in its package, the slice whose pg driver holds its SQL: its analytical contract is its SQL queries (architecture/sql.md,
// "Analytical contracts").
// The server api of the slice whose SQL an owner's is, from the repository.
const apiOf = (repo, o) => {
  const pkg = besideSql(o.dir)
  return join(pkg, home(join(repo, pkg), 'api'))
}
const DECLARED = /\bview: '([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)',\s*published: true\b/g
function published(repo, o) {
  const api = apiOf(repo, o)
  const views = new Set()
  for (const f of namedIn(repo, api, '.ts')) {
    for (const m of readFileSync(join(repo, api, f), 'utf8').matchAll(DECLARED)) {
      views.add(m[1])
    }
  }
  return views
}

// The queries a feat declares among its calls, each `view:
// '<feat>.<view>'` in a source of its server layer's api, published to its
// analytical contract or not: what a graft joining it reads it through
// (architecture/grafts.md, "Permission propagation").
const QUERY = /\bview: '([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)'/g
function queried(repo, o) {
  const api = apiOf(repo, o)
  const views = new Set()
  for (const f of namedIn(repo, api, '.ts')) {
    for (const m of readFileSync(join(repo, api, f), 'utf8').matchAll(QUERY)) {
      if (m[1].split('.')[0] === o.name) {
        views.add(m[1])
      }
    }
  }
  return views
}

// What a graft's SQL reads of the feats it joins, each relation it names
// in a FROM, a join or a subquery, and each function of theirs it calls,
// with the function whose body names it, or none at a migration's top
// level, a view's or a policy's.
function joinedIn(tree, bodies, fns, o, s, found) {
  const feats = new Set(s.feats)
  const add = (t, fn, view = null) =>
    walk(t, (key, n) => {
      if (key === 'RangeVar' && feats.has(n.schemaname)) {
        found.joined.push({ graft: o.name, table: `${n.schemaname}.${n.relname}`, fn, view, path: found.at })
      }
      const name = key === 'FuncCall' ? strings(n.funcname) : []
      if (name.length === 2 && feats.has(name[0])) {
        found.called.push({ graft: o.name, fn: name.join('.'), in: fn, path: found.at })
      }
    })
  for (const { stmt } of tree.stmts ?? []) {
    const view = stmt.ViewStmt?.view?.schemaname ? `${stmt.ViewStmt.view.schemaname}.${stmt.ViewStmt.view.relname}` : null
    add(stmt, stmt.CreateFunctionStmt ? strings(stmt.CreateFunctionStmt.funcname).join('.') : null, view)
  }
  bodies.forEach((b, i) => add(b, fns[i]))
}

// What each function's body reads and calls, by its call signature, each
// overload apart, and each view's query, by the view's name: the
// relations it names in a FROM, a join or a subquery, and the functions
// it calls by a qualified name, for the ends a guard binds
// (`tools/flows.mjs`). A bare name reaches only the catalog: a slice
// makes a function only in its own schema, and sets no search_path but
// the catalog's, which this check refuses. A function or a view made
// again in a later file is read again, as Postgres replaces it.
function readsIn(tree, bodies, sigs, o, found) {
  const made = new Map()
  const add = (b, sig) => {
    if (!made.has(sig)) {
      made.set(sig, { name: sig.split('(')[0], view: false, owner: o.name, path: found.at, reads: new Set(), writes: new Set(), calls: new Set() })
    }
    const f = made.get(sig)
    // SQL it builds at run time reads what no check sees (`plpgsql`).
    if (b?.dynamic !== undefined) {
      f.dynamic = true
    }
    walk(b, (key, n) => {
      if (key === 'RangeVar' && n.schemaname && !catalog.has(n.schemaname)) {
        f.reads.add(`${n.schemaname}.${n.relname}`)
      }
      const name = key === 'FuncCall' ? strings(n.funcname) : []
      if (name.length === 2 && !catalog.has(name[0])) {
        f.calls.add(name.join('.'))
      }
    })
    written(b).filter((rv) => rv?.schemaname).forEach((rv) => f.writes.add(`${rv.schemaname}.${rv.relname}`))
  }
  for (const { stmt } of tree.stmts ?? []) {
    const fn = stmt.CreateFunctionStmt
    if (fn?.sql_body) {
      add(fn.sql_body, signature(strings(fn.funcname).join('.'), fn.parameters))
    }
    // A view, kept by its name: a body reading it reads what it reads.
    const view = stmt.ViewStmt ?? (stmt.CreateTableAsStmt?.objtype === 'OBJECT_MATVIEW' ? { view: stmt.CreateTableAsStmt.into.rel, query: stmt.CreateTableAsStmt.query } : null)
    if (view?.view?.schemaname) {
      const name = `${view.view.schemaname}.${view.view.relname}`
      made.delete(name)
      add(view.query, name)
      made.get(name).view = true
    }
  }
  bodies.forEach((b, i) => add(b, sigs[i]))
  for (const [sig, f] of made) {
    found.bodies.set(sig, f)
  }
}

// The SQL a graft's server TypeScript sends, each literal of a source in
// its `server/`, its drivers and its api alike, but its tests, read as its .sql files are for
// what it reads of the feats it joins (`joined`), by file and line: a
// template's span naming a constant its file binds to a string reads as
// that string (`literals`), any other stands in as a parameter, and a
// literal that does not parse whole, a fragment or one whose span stands
// in for SQL, is parsed again with each span a name, then read by
// Postgres's own lexer for each relation it names after a FROM or a JOIN.
// A relation whose schema or name a span stands in for, of no schema but
// a feat's, is built at run time, which no check reads (`found.unread`).
function sources(repo, dir) {
  return under(repo, dir, ['_tests']).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
}
const SPAN = /__span_(\d+)__/
const spanned = (sql) => sql.replace(/\$\$?(\d+)/g, '__span_$1__')
const shown = (name) => name.replace(/__span_(\d+)__/g, '$$$1')
function driven(repo, lib, o, s, found) {
  const feats = new Set(s.feats)
  for (const file of sources(repo, join(besideSql(o.dir), 'server'))) {
    for (const { text, line } of literals(readFileSync(join(repo, file), 'utf8'), file, { bound: true })) {
      const add = (schema, relname) => feats.has(schema) && found.joined.push({ graft: o.name, table: `${schema}.${relname}`, fn: null, view: null, path: `${file}:${line}` })
      const unread = (schema, name, kind = 'relation') => (!schema || feats.has(schema)) && found.unread.push({ graft: o.name, relation: name, kind, path: `${file}:${line}` })
      const call = (schema, fn) => feats.has(schema) && found.called.push({ graft: o.name, fn: `${schema}.${fn}`, in: null, path: `${file}:${line}` })
      let tree
      try {
        tree = lib.parseSync(text)
      } catch {
        try {
          tree = lib.parseSync(spanned(text))
        } catch {
          const { relations, calls, built } = named(lib, text)
          relations.forEach(([schema, relname]) => add(schema, relname))
          calls.forEach(([schema, fn]) => call(schema, fn))
          built.forEach(([schema, name, kind]) => unread(schema, name, kind))
          continue
        }
      }
      walk(tree, (key, n) => {
        if (key === 'RangeVar' && (SPAN.test(n.schemaname ?? '') || SPAN.test(n.relname))) {
          unread(SPAN.test(n.schemaname ?? '') ? null : n.schemaname, shown([n.schemaname, n.relname].filter(Boolean).join('.')))
        } else if (key === 'RangeVar') {
          add(n.schemaname, n.relname)
        }
        const name = key === 'FuncCall' ? strings(n.funcname) : []
        if (name.some((part) => SPAN.test(part))) {
          unread(name.length === 2 && !SPAN.test(name[0]) ? name[0] : null, shown(name.join('.')), 'function')
        } else if (name.length === 2) {
          call(...name)
        }
      })
    }
  }
}

// The relations a fragment of SQL names after a FROM or a JOIN, each its
// schema and name, and the functions it calls, a qualified name before a
// parenthesis wherever it stands, read by Postgres's lexer, so a comment
// or a string value is never read as one. And those a span builds,
// `built`, a relation or a function whose schema or name a parameter
// stands in for, each its schema where a literal names it, how it reads
// and which it is.
function named(lib, sql) {
  let tokens
  try {
    // A span renders as `$<n>`, and `$$<n>` where the literal writes the
    // parameter's own `$` before it, which the lexer reads as a quote.
    tokens = lib.scanSync(sql.replace(/\$\$\d+/g, ' $1 ')).tokens
  } catch {
    return { relations: [], calls: [], built: [] }
  }
  const word = (i) => tokens[i]?.text?.toUpperCase()
  const identifier = (i) => {
    const t = tokens[i]
    if (!t || (t.tokenName !== 'IDENT' && ![1, 2, 3].includes(t.keywordKind))) {
      return null
    }
    return t.text.startsWith('"') ? t.text.slice(1, -1).replaceAll('""', '"') : t.text.toLowerCase()
  }
  // A parameter, or a name a span is part of, as `line_$1`.
  const span = (i) => tokens[i]?.tokenName === 'PARAM' || (tokens[i]?.tokenName === 'IDENT' && /\$\d/.test(tokens[i].text))
  const after = (i) => {
    let j = i + 1
    while (['ONLY', 'LATERAL'].includes(word(j))) j++
    return j
  }
  const keywords = tokens.flatMap((_, i) => (['FROM', 'JOIN'].includes(word(i)) ? [i] : []))
  const starts = keywords.map(after)
  const qualified = (i) => identifier(i) && !span(i) && word(i + 1) === '.' && identifier(i + 2) && !span(i + 2)
  // A name is built in SQL: a literal that starts as a statement does, or,
  // for a relation, writes its FROM or JOIN in capitals, as no sentence does.
  const statement = ['SELECT', 'WITH', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'TABLE', 'VALUES', '('].includes(word(0))
  const builds = (j, kind) => {
    if (span(j)) {
      return [[null, word(j + 1) === '.' ? `${tokens[j].text}.${tokens[j + 2]?.text ?? ''}` : tokens[j].text, kind]]
    }
    return identifier(j) && word(j + 1) === '.' && span(j + 2) ? [[identifier(j), `${identifier(j)}.${tokens[j + 2].text}`, kind]] : []
  }
  const called = (i) => word(i - 1) !== '.' && (word(i + 1) === '(' || (word(i + 1) === '.' && word(i + 3) === '('))
  return {
    relations: starts.flatMap((j) => (qualified(j) && word(j + 3) !== '(' ? [[identifier(j), identifier(j + 2)]] : [])),
    calls: tokens.flatMap((_, i) => (word(i - 1) !== '.' && qualified(i) && word(i + 3) === '(' ? [[identifier(i), identifier(i + 2)]] : [])),
    built: [
      ...keywords.filter((i) => statement || /^(FROM|JOIN)$/.test(tokens[i].text)).map(after).flatMap((j) => builds(j, 'relation')),
      ...(statement ? tokens.flatMap((_, i) => (called(i) && !starts.includes(i) ? builds(i, 'function') : [])) : []),
    ],
  }
}

// A graft reads a feat it joins only through the feat's published
// queries, the views it declares among its calls, each reading as its
// reader, never its tables; and a guard that must judge the whole,
// through the feat's guard query, a view commented 'guard query: <what it
// reads>', read in the body of a guard the graft registers and granted to
// cella_guards alone, by name or by a schema's all made after it
// (architecture/grafts.md, "Permission propagation"); and a graft's contributions view, a
// feat's contributions view, which the feat's contract publishes for the
// port alone, with no exception. A core graft, which puts the core feats it
// joins under the circles' row-level policies, names their tables, and
// the rule is a graft's of feats.
const GUARD_QUERY = /^guard query: \S/
export function joined(found) {
  const out = []
  const said = new Set()
  const say = (msg) => !said.has(msg) && said.add(msg) && out.push(msg)
  const guardQueries = new Map([...(found.views?.values() ?? [])].filter((v) => GUARD_QUERY.test(v.comment ?? '')).map((v) => [v.name, v]))
  const guards = new Set((found.guards ?? []).filter((g) => g.fn).map((g) => `${schemaOf(g.owner)}:${g.fn.split('(')[0]}`))
  const guardOf = (feat) => [...guardQueries.keys()].filter((v) => v.startsWith(`${feat}.`)).join(', ')
  // A relation or a function a graft's TypeScript names by a span its file
  // binds to no constant string is built at run time, which no check
  // reads, so it may be any feat's table or a function reading one.
  for (const r of found.unread ?? []) {
    say(`${r.path}: ${r.graft} ${r.kind === 'function' ? 'calls' : 'reads'} ${r.relation}, a ${r.kind ?? 'relation'} its TypeScript builds at run time, which no check reads: name the ${r.kind ?? 'relation'} in the SQL, or bind it by const to a string in the same file, so the check reads it (architecture/grafts.md, "Permission propagation")`)
  }
  for (const r of found.joined ?? []) {
    const feat = r.table.split('.')[0]
    const queries = [...(found.queries?.get(feat) ?? [])]
    if (queries.includes(r.table)) {
      continue
    }
    // A graft's contributions read the feat's contributions, each
    // person's part of what it lets out, which only the port reads, as
    // the graft's do.
    if (r.view && found.contributing?.has(r.view) && found.contributing.has(r.table)) {
      continue
    }
    if (guardQueries.has(r.table)) {
      if (!r.fn || !guards.has(`${schemaOf(r.graft)}:${r.fn}`)) {
        say(`${r.path}: ${r.graft} reads ${r.table}, ${feat}'s guard query, ${r.fn ? `in ${r.fn}, which it registers as no guard` : 'outside a function'}: only a guard reads a guard query, run as cella_guards; read ${feat}'s published queries instead (architecture/grafts.md, "Permission propagation")`)
      }
      continue
    }
    say(`${r.path}: ${r.graft} reads ${r.table}, a table of ${feat}, which it joins: a graft reads a feat only through its published queries, ${queries.length ? queries.join(', ') : `none of which ${feat} declares yet`}, and in a guard through its guard query${guardOf(feat) ? `, ${guardOf(feat)}` : ''} (architecture/grafts.md, "Permission propagation")`)
  }
  // A joined feat's function a graft calls is a read of the feat's tables
  // where it reads one, itself or through the feat's functions it calls,
  // past the feat's published queries: the feat publishes it as a query,
  // commented 'query: <what it reads>' and reading as its caller, or
  // declares what it shares, 'audience: …'; a function that writes the
  // feat's tables is its published write, which a graft calls (writes
  // stay home), and one that reads none of them, a pure one, is no read.
  // Only a function that writes the feat's tables itself is its write: one
  // that reads them and calls a write of the feat's, directly or through
  // another of its functions, still reads them, so a write it calls
  // excuses no read. A name is judged by each of its overloads, since the
  // check cannot tell which one a call resolves to: it is refused where
  // any overload reads the feat's tables and writes none, and what any
  // overload of a name called within the feat reads counts as read. SQL
  // a function runs by EXECUTE is read where it is a literal, and SQL it
  // builds at run time, which no check reads, counts as a read of the
  // feat's tables (`plpgsql`).
  const overloads = (name) => [...(found.bodies?.values() ?? [])].filter((f) => !f.view && f.name === name)
  const reach = (f, feat, seen) => {
    if ([...f.writes].some((t) => t.startsWith(`${feat}.`))) {
      return new Set()
    }
    const queries = found.queries?.get(feat) ?? new Set()
    const reads = new Set([...f.reads].filter((t) => t.startsWith(`${feat}.`) && !queries.has(t)))
    if (f.dynamic) {
      reads.add(`SQL ${f.name} builds at run time, which no check reads`)
    }
    for (const c of [...f.calls].filter((c) => c.startsWith(`${feat}.`) && !seen.has(c))) {
      seen.add(c)
      overloads(c).forEach((g) => reach(g, feat, seen).forEach((t) => reads.add(t)))
    }
    return reads
  }
  const declares = (name) => [...(found.callable?.values() ?? [])].filter((f) => f.name === name)
  const publishes = (name) => {
    const made = declares(name)
    return made.length > 0 && made.every((f) => (/^query: \S/.test(f.comment ?? '') && !f.definer) || /^audience: \S/.test(f.comment ?? ''))
  }
  for (const r of found.called ?? []) {
    const feat = r.fn.split('.')[0]
    if (publishes(r.fn)) {
      continue
    }
    const reading = [...(found.bodies?.entries() ?? [])]
      .filter(([, f]) => !f.view && f.name === r.fn)
      .map(([sig, f]) => [sig, reach(f, feat, new Set([r.fn]))])
      .filter(([, d]) => d.size)
    if (!reading.length) {
      continue
    }
    const reads = new Set(reading.flatMap(([, d]) => [...d]))
    const queries = [...(found.queries?.get(feat) ?? [])]
    const sig = reading[0][0]
    say(`${r.path}: ${r.graft} calls ${r.fn}, a function of ${feat}, which it joins, reading ${[...reads].sort().join(', ')}: a graft reads a feat only through its published queries, ${queries.length ? queries.join(', ') : `none of which ${feat} declares yet`}; read one, or publish the function as ${feat}'s query, COMMENT ON FUNCTION ${sig} IS 'query: <what it reads>', reading as its caller (architecture/grafts.md, "Permission propagation")`)
  }
  // A function published as a query reads as its caller, as a query does.
  for (const f of found.callable?.values() ?? []) {
    if (f.definer && /^query: /.test(f.comment ?? '')) {
      say(`${f.path}: ${f.name} is a query and runs as its owner, past every row-level policy: a query reads as its caller, so make it SECURITY INVOKER, or declare what it shares, 'audience: …' (architecture/package.md, "Queries in SQL")`)
    }
  }
  // Each guard query reads as its owner, and is read by cella_guards,
  // granted SELECT and not revoked since, and by no one else.
  const reaches = (g, v) => g.on === v.name || (g.schema && v.name.startsWith(`${g.schema}.`) && g.made.has(v.name))
  for (const v of guardQueries.values()) {
    if (v.invoker) {
      say(`${v.path}: ${v.name} is a guard query and reads as its reader, through every row-level policy: a guard query reads the whole a guard judges, as its owner, never WITH (security_invoker = true) (architecture/grafts.md, "Permission propagation")`)
    }
    let read = false
    for (const g of (found.grants ?? []).filter((g) => reaches(g, v))) {
      const others = g.roles.filter((r) => r !== 'cella_guards')
      if (g.grant && others.length) {
        say(`${g.path}: grants ${v.name}, a guard query, to ${others.join(', ')}: a guard query reads past every row-level policy, and only cella_guards may read it (architecture/grafts.md, "Permission propagation")`)
      }
      if (g.roles.includes('cella_guards') && g.select) {
        read = g.grant
      }
    }
    if (!read) {
      say(`${v.path}: ${v.name} is a guard query cella_guards cannot read, granted no SELECT or revoked since: grant SELECT on it to cella_guards, and to no one else (architecture/grafts.md, "Permission propagation")`)
    }
  }
  return out
}

// A slice's analytical contract: views in its own schema, read as their
// owner, and comments on them; personal columns shown only where
// declared, and a secured table's rows only as sums.
const CONTRACT = 'analytics.sql'
// The analytics port's own SQL, org's core feat beside the slices: its
// schema, `analytics`, and its contract, the log's head each run of the
// shell is stamped with. No other core publishes a contract.
const PORT = /(^|\/)core\/feats\/analytics\/server\/drivers\/pg$/
const aggregates = new Set(['sum', 'count', 'avg', 'min', 'max', 'bool_and', 'bool_or', 'every', 'array_agg', 'string_agg', 'jsonb_agg', 'jsonb_object_agg'])

// The tables and views a query reads, qualified, its subqueries' and CTEs'
// among them.
function read(query) {
  const out = []
  walk(query, (key, n) => {
    if (key === 'RangeVar' && n.schemaname) {
      out.push(`${n.schemaname}.${n.relname}`)
    }
  })
  return out
}

// The columns a policy's test says whose a row is by: compared with
// cella.reader(), or the key cella.reaches() opens a row by, or that
// cella.reached() holds.
function readers(qual) {
  const out = []
  walk(qual, (key, n) => {
    if (key === 'FuncCall' && strings(n.funcname).join('.') === 'cella.reaches') {
      const col = strings(n.args?.[1]?.ColumnRef?.fields).at(-1)
      if (col) {
        out.push(col)
      }
    }
    if (key === 'A_Expr' && n.kind === 'AEXPR_OP_ANY') {
      let set = false
      walk(n.rexpr, (k, x) => {
        if (k === 'FuncCall' && strings(x.funcname).join('.') === 'cella.reached') {
          set = true
        }
      })
      const col = strings(n.lexpr?.ColumnRef?.fields).at(-1)
      if (set && col) {
        out.push(col)
      }
    }
  })
  const isReader = (n) => {
    let hit = false
    walk(n, (key, x) => {
      if (key === 'FuncCall' && strings(x.funcname).join('.') === 'cella.reader') {
        hit = true
      }
    })
    return hit
  }
  walk(qual, (key, n) => {
    if (key === 'A_Expr' && strings(n.name)[0] === '=') {
      for (const [a, b] of [[n.lexpr, n.rexpr], [n.rexpr, n.lexpr]]) {
        const col = strings(a?.ColumnRef?.fields).at(-1)
        if (col && isReader(b)) {
          out.push(col)
        }
      }
    }
  })
  return out
}

// A view's shape: its name, its columns' names, the arms of its set
// operation, and how a column reference resolves to the columns of the
// tables it names, `schema.table.column`.
function shape(v) {
  const view = `${v.view.schemaname}.${v.view.relname}`
  const tables = new Map()
  walk(v.query, (key, n) => {
    if (key === 'RangeVar' && n.schemaname) {
      tables.set(n.alias?.aliasname ?? n.relname, `${n.schemaname}.${n.relname}`)
    }
  })
  // Its table's column by alias, or any named table's.
  const resolve = (ref) => {
    const f = strings(ref.fields)
    if (f.length >= 2) {
      const t = tables.get(f.at(-2))
      return t ? [`${t}.${f.at(-1)}`] : []
    }
    return f.length ? [...new Set(tables.values())].map((t) => `${t}.${f[0]}`) : []
  }
  const arms = (q) => (q?.op && q.op !== 'SETOP_NONE' ? [...arms(q.larg), ...arms(q.rarg)] : [q])
  const selects = arms(v.query.SelectStmt)
  const names = (v.aliases ?? []).map((a) => a.String?.sval)
  selects[0].targetList?.forEach((t, i) => {
    names[i] ??= t.ResTarget.name ?? strings(t.ResTarget.val?.ColumnRef?.fields).at(-1)
  })
  return { view, names, selects, resolve }
}

const aggregate = (x) => !x.over && (x.agg_star || aggregates.has(strings(x.funcname).at(-1)))

// The columns an expression references, every one or only those outside
// an aggregate, which a sum over the rows shows no single value of.
function refs(n, shown = false) {
  const out = []
  const visit = (key, x) => {
    if (key === 'ColumnRef') {
      out.push(x)
      return
    }
    if (shown && key === 'FuncCall' && aggregate(x)) {
      return
    }
    if (Array.isArray(x)) {
      x.forEach((y) => visit(key, y))
    } else if (x && typeof x === 'object') {
      for (const [k, y] of Object.entries(x)) {
        visit(k, y)
      }
    }
  }
  visit(null, n)
  return out
}

// What a view shows of a column that is personal or says whose a row is
// carries over to its own column, for a contract that reads the view.
function carry(v, found) {
  const { view, names, selects, resolve } = shape(v)
  for (const q of selects) {
    q.targetList?.forEach((t, i) => {
      const cols = refs(t.ResTarget.val, true).flatMap(resolve)
      if (cols.some((c) => found.readers.has(c))) {
        found.readers.add(`${view}.${names[i]}`)
      }
      if (cols.some((c) => found.personal.includes(c) || found.carried.has(c))) {
        found.carried.add(`${view}.${names[i]}`)
      }
      if (t.ResTarget.val?.ColumnRef && cols.some((c) => found.circles.has(c))) {
        found.circles.add(`${view}.${names[i]}`)
      }
    })
  }
}

// A column reference or an expression as the parser reads it, wherever
// it stands in the text.
const bare = (n) => JSON.stringify(n, (k, x) => (k === 'location' ? undefined : x))

// Whether a select sums its rows, and by what: the names of the columns
// that show its GROUP BY keys, and the keys it shows no column of.
function grouping(q, names) {
  const targets = (q.targetList ?? []).map((t) => bare(t.ResTarget.val))
  const keys = []
  const loose = []
  for (const g of q.groupClause ?? []) {
    const f = strings(g.ColumnRef?.fields)
    let i = targets.indexOf(bare(g))
    if (i < 0 && f.length === 1) {
      i = names.indexOf(f[0])
    }
    if (i < 0) {
      loose.push(g)
    } else {
      keys.push(names[i])
    }
  }
  const sums = (q.groupClause ?? []).length > 0 || (q.targetList ?? []).some((t) => summing(t.ResTarget.val))
  return { sums, keys, loose }
}

// A view's measures: each column that sums a value with `sum`, outside
// any subquery, by a sum no column before it holds, so one it computes
// from its own sums, a share of one, has no measure of its own.
function measures(selects, names) {
  const seen = new Set()
  const out = []
  for (const q of selects) {
    q.targetList?.forEach((t, i) => {
      const own = []
      const visit = (key, x) => {
        if (key === 'SubLink') {
          return
        }
        if (key === 'FuncCall' && !x.over && strings(x.funcname).at(-1) === 'sum') {
          own.push(bare(x))
        } else if (Array.isArray(x)) {
          x.forEach((y) => visit(key, y))
        } else if (x && typeof x === 'object') {
          for (const [k, y] of Object.entries(x)) {
            visit(k, y)
          }
        }
      }
      visit(null, t.ResTarget.val)
      if (own.some((s) => !seen.has(s)) && !out.includes(names[i])) {
        out.push(names[i])
      }
      own.forEach((s) => seen.add(s))
    })
  }
  return out
}

// Whether an expression sums the rows of its own select: an aggregate
// outside any subquery in it.
function summing(n) {
  let hit = false
  const visit = (key, x) => {
    if (hit || key === 'SubLink') {
      return
    }
    if (key === 'FuncCall' && aggregate(x)) {
      hit = true
    } else if (Array.isArray(x)) {
      x.forEach((y) => visit(key, y))
    } else if (x && typeof x === 'object') {
      for (const [k, y] of Object.entries(x)) {
        visit(k, y)
      }
    }
  }
  visit(null, n)
  return hit
}

// A view's audience, from its comment: scoped by its circle column and
// the column that says whose a row is, or shared by the columns it sums by;
// or the contributions to a shared view of its contract, each person's
// part of each of its cells, read by a feat's powers, with the floor they
// declare, `; floor <n> contributors, largest <p>%, two <q>%`, null where
// they declare none, and the contributions they draw on,
// `; drawing on <view>, …`.
const CONTRIBUTIONS = /^audience: contributions to ([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*), read by ([a-z][a-z0-9-]*)(?=$|[.;:] )/
const FLOOR = /^audience: contributions to [^;]*; floor ([0-9]+) contributors, largest ([0-9]+(?:\.[0-9]+)?) ?%, two ([0-9]+(?:\.[0-9]+)?) ?%(?:; drawing on ([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*(?:, [a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)*))?(?=$|[.;:] )/
const AUDIENCE = /^audience: (scoped|shared)(?: by ([a-z_][a-z0-9_]*(?:(?:, | and )[a-z_][a-z0-9_]*)*))?(?: as read by ([a-z_][a-z0-9_]*))?(?=$|[.;:] )/
function audience(comment) {
  const c = CONTRIBUTIONS.exec(comment ?? '')
  if (c) {
    const f = FLOOR.exec(comment)
    return {
      contributions: c[1],
      feat: c[2],
      by: [],
      floor: f ? { contributors: Number(f[1]), largest: Number(f[2]), two: Number(f[3]) } : null,
      drawing: f?.[4]?.split(', ') ?? [],
    }
  }
  const m = AUDIENCE.exec(comment ?? '')
  if (!m) {
    return null
  }
  const by = m[2] ? m[2].split(/, | and /) : []
  return m[1] === 'scoped' ? { scoped: true, by, circle: by[0], whose: by[1], extra: by.slice(2), read: m[3] } : { scoped: false, by }
}

function contract(tree, o, fail, found, queries) {
  if (o.kind === 'core') {
    if (!PORT.test(o.dir) && o.lib !== CIRCLES && o.lib !== PEOPLE && o.lib !== FIELDS) {
      fail('an analytical contract is a feat\'s or a graft\'s, never a core\'s but the analytics port\'s, the circles\', the people\'s and the fields\'')
      return
    }
    const own = PORT.test(o.dir) ? 'analytics' : o.lib
    for (const { stmt } of tree.stmts ?? []) {
      if (stmt.ViewStmt && stmt.ViewStmt.view?.schemaname !== own) {
        fail(`${stmt.ViewStmt.view?.relname}: a core feat publishes only in its own schema, ${own}`)
      }
    }
  }
  // The view columns the contract declares, personal or not, and each
  // view's audience.
  const declared = new Set()
  const personalColumns = new Set()
  const special = new Set()
  const audiences = new Map()
  for (const { stmt } of tree.stmts ?? []) {
    const [type, b] = Object.entries(stmt)[0]
    if (type === 'CommentStmt' && ['OBJECT_COLUMN', 'OBJECT_VIEW'].includes(b.objtype)) {
      if (b.objtype === 'OBJECT_COLUMN' && /^(not )?personal: ./.test(b.comment ?? '')) {
        declared.add(strings(b.object?.List?.items).join('.'))
        if (/^personal: ./.test(b.comment)) {
          personalColumns.add(strings(b.object?.List?.items).join('.'))
        }
      }
      if (b.objtype === 'OBJECT_COLUMN' && /^special: ./.test(b.comment ?? '')) {
        special.add(strings(b.object?.List?.items).join('.'))
      }
      if (b.objtype === 'OBJECT_VIEW') {
        audiences.set(strings(b.object?.List?.items).join('.'), audience(b.comment))
        if (CONTRIBUTIONS.test(b.comment ?? '')) {
          ;(found.contributing ??= new Set()).add(strings(b.object?.List?.items).join('.'))
        }
      }
    } else if (type !== 'ViewStmt') {
      fail(`holds ${type.replace(/Stmt$/, '')}: an analytical contract holds only views and comments on them`)
    }
  }
  const personal = (c) => found.personal.includes(c) || found.carried.has(c)
  // Each view's measures, the columns it sums, which its contributions show.
  const sums = new Map()
  for (const { stmt } of tree.stmts ?? []) {
    if (stmt.ViewStmt) {
      const { view, names, selects } = shape(stmt.ViewStmt)
      sums.set(view, measures(selects, names))
    }
  }
  for (const c of special) {
    const view = c.split('.').slice(0, 2).join('.')
    const of = audiences.get(view)?.contributions
    if (!of || !(sums.get(of) ?? []).includes(c.split('.')[2])) {
      fail(`${c} is marked special, and is no measure of a contributions view: mark special only a contributions column of a measure its counted view sums`)
    }
  }
  for (const { stmt } of tree.stmts ?? []) {
    const v = stmt.ViewStmt
    if (!v) {
      continue
    }
    const { view, names, selects, resolve } = shape(v)
    if ((v.options ?? []).some((d) => d.DefElem?.defname === 'security_invoker')) {
      fail(`${view} is security_invoker: a contract's view reads as its owner, so cella_analytics needs no grant on a table`)
    }
    const aud = audiences.get(view)
    if (!aud?.contributions && !PORT.test(o.dir) && !queries.has(view)) {
      fail(`${view} is declared by no query: a slice's analytical contract is its SQL queries, so declare it in its server slice's queries, ts/src/api/contract.ts, as { view: '${view}', published: true, … } (architecture/sql.md, "Analytical contracts")`)
    }
    if (!aud) {
      fail(`${view} declares no audience: comment it 'audience: scoped by <circle column>' or 'audience: shared by <columns>'`)
    } else {
      for (const c of aud.by.filter((c) => !names.includes(c))) {
        fail(`${view} names ${c} in its audience, which it does not show`)
      }
      if (aud.read && !(o.kind === 'core' && o.lib === FIELDS && aud.scoped)) {
        fail(`${view} is read as read by ${aud.read}: only core field's values hang on other feats' records, each read by its record's feat; scope a view by the circle of the records it shows, 'audience: scoped by <circle column>'`)
      }
      if (aud.contributions) {
        contributions(view, aud, audiences.get(aud.contributions), sums.get(aud.contributions) ?? [], names, selects, personalColumns, fail)
        floor(view, aud, o, fail)
      } else if (aud.scoped) {
        scoped(view, aud, names, selects, resolve, fail, found)
      } else {
        shared(view, aud, names, selects, resolve, fail, found)
      }
    }
    for (const q of selects) {
      q.targetList?.forEach((t, i) => {
        const shown = refs(t.ResTarget.val, true).flatMap(resolve).filter(personal)
        if (shown.length && !declared.has(`${view}.${names[i]}`)) {
          fail(`${view}.${names[i]} shows ${shown[0]}, which is personal: comment the view's column 'personal: why' or 'not personal: why', or leave it out`)
        }
      })
      const secured = read(q).filter((t) => found.secured.has(t))
      // Core field's values, each kept by the port where its reader reads
      // the record it is on, by the feat keeping it.
      if (!secured.length || (aud?.read && o.kind === 'core' && o.lib === FIELDS)) {
        continue
      }
      const { sums } = grouping(q, names)
      // The rows a policy opens by their circle alone, kept by `col IS
      // NULL` in the view's own test.
      const kept = new Set()
      const tests = q.whereClause?.BoolExpr?.boolop === 'AND_EXPR' ? q.whereClause.BoolExpr.args : [q.whereClause]
      for (const t of tests) {
        if (t?.NullTest?.nulltesttype === 'IS_NULL' && t.NullTest.arg?.ColumnRef) {
          resolve(t.NullTest.arg.ColumnRef).filter((c) => found.open.has(c)).forEach((c) => kept.add(c.split('.').slice(0, 2).join('.')))
        }
      }
      const shut = secured.filter((t) => !kept.has(t))
      if (!sums && shut.length) {
        fail(`${view} shows the rows of ${shut[0]}, which is under row-level security: a contract shows its rows only as sums, or those its policy opens by their circle alone, kept by 'col IS NULL'`)
      }
      for (const g of q.groupClause ?? []) {
        const whose = refs(g).flatMap(resolve).find((c) => found.readers.has(c))
        if (!whose) {
          continue
        }
        const i = (q.targetList ?? []).findIndex((t) => refs(t.ResTarget.val, true).flatMap(resolve).includes(whose))
        if (i < 0 || !declared.has(`${view}.${names[i]}`)) {
          fail(`${view} sums by ${whose}, which says whose a row is: show it as a column commented 'personal: why' or 'not personal: why', or sum over everyone`)
        }
      }
    }
  }
}

// A scoped view shows one row per record, each with the circle that owns
// it, and names the column that says whose a row is wherever it shows one.
function scoped(view, aud, names, selects, resolve, fail, found) {
  if (aud.extra.length) {
    fail(`${view} names ${aud.extra.join(', ')} past its circle and whose: 'audience: scoped by <circle> and <whose>'`)
  }
  const says = (t) => refs(t.ResTarget.val, true).flatMap(resolve).some((c) => found.readers.has(c))
  for (const q of selects) {
    if (grouping(q, names).sums) {
      fail(`${view} is scoped and sums: a scoped view shows one row per record, and a sum is shared`)
    }
    const circle = q.targetList?.[names.indexOf(aud.circle)]?.ResTarget.val?.ColumnRef
    // Read by each row's feat: the column naming it is the feat that
    // plugged the socket for its record's kind, and its circle is the
    // record's, as that feat's holder gave it.
    if (aud.read) {
      const feat = q.targetList?.[names.indexOf(aud.read)]?.ResTarget.val?.ColumnRef
      if (!(feat && resolve(feat).includes('cella.plug.owner'))) {
        fail(`${view}.${aud.read} is no feat keeping a record: a view read by each row's feat shows, by that name, the owner of the socket its record's kind plugs, cella.plug.owner`)
      }
    } else if (names.includes(aud.circle) && !(circle && resolve(circle).some((c) => found.circles.has(c)))) {
      fail(`${view}.${aud.circle} is no record's owning circle: a scoped view shows the circle column of the records it shows`)
    }
    q.targetList?.forEach((t, i) => {
      if (names[i] === aud.whose) {
        if (!says(t)) {
          fail(`${view}.${names[i]} does not say whose a row is: no row-level policy opens its rows by it`)
        }
      } else if (says(t)) {
        fail(`${view}.${names[i]} says whose a row is: name it, 'audience: scoped by ${aud.circle} and ${names[i]}'`)
      }
    })
  }
}

// The contributions to a shared view count that view, one of the same
// contract: they sum, by the columns it is shared by, `person` and
// `circle`, each a column they show, `person` commented personal, and
// show a column of each measure the view sums, by its name, what each
// person put into it, so the port tests every measure the view discloses.
function contributions(view, aud, of, sums, names, selects, declared, fail) {
  if (!of || of.scoped || of.contributions) {
    fail(`${view} counts ${aud.contributions}, which is no shared view of its contract: 'audience: contributions to <shared view>, read by <feat>'`)
    return
  }
  const keys = [...of.by, 'person', 'circle']
  for (const c of [...keys, ...sums].filter((c) => !names.includes(c))) {
    fail(`${view} does not show ${c}: contributions show the columns ${aud.contributions} is shared by, person, circle and each measure it sums, by its name (${sums.join(', ')})`)
  }
  if (names.includes('person') && !declared.has(`${view}.person`)) {
    fail(`${view}.person says whose a contribution is: comment it 'personal: why'`)
  }
  for (const q of selects) {
    const g = grouping(q, names)
    if (!g.sums) {
      fail(`${view} does not sum: contributions are each person's part of a cell, summed by ${keys.join(', ')}`)
      continue
    }
    for (const k of g.loose) {
      fail(`${view} groups by ${strings(k.ColumnRef?.fields).join('.') || 'an expression'}, which it does not show: contributions group by ${keys.join(', ')}`)
    }
    for (const k of g.keys.filter((k) => !keys.includes(k))) {
      fail(`${view} groups by ${k}: contributions group by ${keys.join(', ')}, and no finer`)
    }
    for (const k of keys.filter((k) => names.includes(k) && !g.keys.includes(k))) {
      fail(`${view} does not group by ${k}: contributions group by ${keys.join(', ')}`)
    }
  }
}

// The contributions to a counted view declare its floor, the values its
// cells are released at where the org's rule names none: the fewest
// contributors, a whole number from 1 to 200, and the largest share and
// the two largest's, in percent, the two's no less than one's; and draw
// only on other contributions of the feats a graft joins, or of its
// lower grafts, a feat's only on its own.
function floor(view, aud, o, fail) {
  const f = aud.floor
  if (!f) {
    fail(`${view} declares no floor: comment it 'audience: contributions to ${aud.contributions}, read by ${aud.feat}; floor <n> contributors, largest <p>%, two <q>%', the values its cells are released at where the org's rule names none (architecture/sql.md, "Analytical contracts")`)
    return
  }
  if (!Number.isInteger(f.contributors) || f.contributors < 1 || f.contributors > 200) {
    fail(`${view}'s floor counts ${f.contributors} contributors: a whole number from 1 to 200`)
  }
  if (f.largest > 100 || f.two > 100 || f.two < f.largest) {
    fail(`${view}'s floor, largest ${f.largest}% and two ${f.two}%: each share from 0 to 100, and two people put in at least what one does`)
  }
  const mine = o.kind === 'graft' ? o.name.split('-').concat(o.grafts.filter((g) => g.split('-').length < o.name.split('-').length && g.split('-').every((p) => o.name.split('-').includes(p)))).map(schemaOf) : [view.split('.')[0]]
  for (const d of aud.drawing) {
    if (d === view) {
      fail(`${view} draws on itself: it draws on the contributions of the feats its cells' figures are`)
    } else if (!mine.includes(d.split('.')[0]) || !d.endsWith('_contributions')) {
      fail(`${view} draws on ${d}, which is no contributions view of ${o.kind === 'graft' ? 'a feat its graft joins' : 'its own'}`)
    }
  }
}

// A shared view sums by exactly the columns it names, at its top level or
// in a view whose rows it shows, and shows no row of a circle's records.
function shared(view, aud, names, selects, resolve, fail, found) {
  for (const q of selects) {
    const g = grouping(q, names)
    if (g.sums) {
      for (const k of g.loose) {
        fail(`${view} groups by ${strings(k.ColumnRef?.fields).join('.') || 'an expression'}, which it does not show: a shared view groups by the columns it names, and no finer`)
      }
      for (const k of g.keys.filter((k) => !aud.by.includes(k))) {
        fail(`${view} groups by ${k}, which its audience does not name: 'audience: shared by ${g.keys.join(', ')}'`)
      }
      for (const n of aud.by.filter((n) => names.includes(n) && !g.keys.includes(n))) {
        fail(`${view} names ${n} in its audience and does not group by it`)
      }
      continue
    }
    for (const t of new Set(read(q).filter((t) => found.owned.has(t)))) {
      const grain = found.summed.get(t)
      if (!grain) {
        fail(`${view} shows the rows of ${t}, which are a circle's records: declare it 'audience: scoped by <circle column>', or sum them`)
        continue
      }
      for (const k of grain) {
        const i = (q.targetList ?? []).findIndex((x) => x.ResTarget.val?.ColumnRef && resolve(x.ResTarget.val.ColumnRef).includes(`${t}.${k}`))
        if (i < 0 || !aud.by.includes(names[i])) {
          fail(`${view} shows ${t}, which sums by ${k}: show it and name it, 'audience: shared by <columns>'`)
        }
      }
    }
  }
}

// The notary's functions that append to the log. A migration calls none
// and writes no cella.log: it changes schemas outside the notary and is
// never an entry. A slice's or a core library's function calls none
// either, since only the app's write appends.
const APPENDS = new Set(['cella.begin', 'cella.submit', 'cella.follow', 'cella.forgo'])
const WRITES = new Set(['InsertStmt', 'UpdateStmt', 'DeleteStmt', 'MergeStmt', 'CopyStmt'])

// What one tree appends: each call of the notary's appending functions
// and each write of cella.log, a function's body aside, which runs when
// it is called and is read on its own.
export function appended(tree) {
  const found = []
  const visit = (node, key) => {
    if (Array.isArray(node)) {
      node.forEach((n) => visit(n, key))
      return
    }
    if (!node || typeof node !== 'object' || key === 'CreateFunctionStmt') {
      return
    }
    const f = key === 'FuncCall' ? strings(node.funcname).join('.') : null
    if (APPENDS.has(f)) {
      found.push(`calls ${f}`)
    }
    if (WRITES.has(key) && node.relation?.schemaname === 'cella' && node.relation.relname === 'log' && (key !== 'CopyStmt' || node.is_from)) {
      found.push('writes cella.log')
    }
    for (const [k, v] of Object.entries(node)) {
      visit(v, k)
    }
  }
  visit(tree, null)
  return found
}

// Collects what the SQL registers as literal rows, for feat-check to
// compare with each op's label: the powers in cella.power, the guards in
// cella.guard, the ops that cite a motion in motion.cites, and the power a
// stance needs in motion.stance_power.
export async function checkSql(repo, apps, known, found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [], foreign: [] }) {
  found.parse = lib.parseSync
  const errors = []
  found.foreign ??= []
  found.secured ??= new Set()
  found.readers ??= new Set()
  found.open ??= new Set()
  found.carried ??= new Set()
  found.follows ??= []
  found.owned ??= new Set()
  found.circles ??= new Set()
  found.summed ??= new Map()
  found.joined ??= []
  found.unread ??= []
  found.called ??= []
  found.queries ??= new Map()
  found.grants ??= []
  found.bodies ??= new Map()
  found.asks ??= []
  found.covers ??= []
  // One file of an owner's SQL, read with what the files before it left.
  const one = (o, s, file, foreign) => {
    const path = join(o.dir, file)
    const fail = (msg) => errors.push(`${path}: ${msg}`)
    const sql = readFileSync(join(repo, path), 'utf8')
    let tree
    try {
      tree = lib.parseSync(sql)
    } catch (e) {
      fail(`does not parse: ${e.message}`)
      return
    }
    found.at = path
    found.text = sql
    inspect(tree, o, s, known, fail, found)
    if (file === CONTRACT) {
      contract(tree, o, fail, found, published(repo, o))
    }
    // Locations are byte offsets.
    const bytes = Buffer.from(sql)
    const bodies = []
    // Each body's function, by name, for a graft's reads (`joinedIn`).
    const fns = []
    // And by its call signature, for what each overload reads (`readsIn`).
    const sigs = []
    // A migration writes no log entry, in a statement or a DO block, the
    // notary's own with every other.
    const runs = [...appended(tree)]
    for (const { stmt, stmt_location: at = 0, stmt_len: len = 0 } of tree.stmts) {
      if (stmt.DoStmt) {
        try {
          runs.push(...block(stmt.DoStmt).flatMap(appended))
        } catch (e) {
          fail(`holds a DO block that does not parse: ${e.message}`)
        }
      }
      const fn = stmt.CreateFunctionStmt
      if (!fn) {
        continue
      }
      const opt = (k) => fn.options?.find((x) => x.DefElem.defname === k)?.DefElem.arg
      const lang = opt('language')?.String?.sval
      const as = strings(opt('as')?.List?.items)[0]
      const before = bodies.length
      const made = []
      if (lang === 'sql' && as) {
        made.push(lib.parseSync(as))
      } else if (lang === 'plpgsql') {
        made.push(...plpgsql(bytes.subarray(at, len ? at + len : undefined).toString()))
      } else if (lang !== 'sql') {
        fail(`${strings(fn.funcname).join('.')} is LANGUAGE ${lang}; a feat's SQL is sql or plpgsql`)
      }
      bodies.push(...made)
      fns.push(...Array(bodies.length - fns.length).fill(strings(fn.funcname).join('.')))
      sigs.push(...Array(bodies.length - sigs.length).fill(signature(strings(fn.funcname).join('.'), fn.parameters)))
      // What it does with its first argument's money, which a fold's
      // is read by (`uncarried`, `amounted`); a later file's replacement
      // takes its place.
      const text = bytes.subarray(at, len ? at + len : undefined).toString()
      const pl = lang === 'plpgsql' ? lib.parsePlPgSQLSync(text).plpgsql_funcs?.[0]?.PLpgSQL_function : null
      ;(found.written ??= new Map()).set(strings(fn.funcname).join('.'), {
        path,
        line: bytes.subarray(0, at).toString().split('\n').length + (text.slice(0, Math.max(0, text.search(/\bCREATE\b/i))).match(/\n/g)?.length ?? 0),
        ...folded(lib.parseSync, [fn.sql_body, ...bodies.slice(before)], pl, fn.parameters?.[0]?.FunctionParameter?.name),
      })
      // Only the app's write appends: a function of a slice's or a core
      // library's SQL, in BEGIN ATOMIC or not, calls none of the notary's
      // appending functions.
      if (!privileged(o)) {
        for (const what of [...made, fn.sql_body ?? []].flatMap(appended)) {
          fail(`makes ${strings(fn.funcname).join('.')}, which ${what}: only the app's write appends to the log, by cella.begin and cella.submit through the notary`)
        }
      }
    }
    for (const what of runs) {
      fail(`${what}: a migration writes no log entry; it changes schemas outside the notary, and data enters by the app's commands`)
    }
    for (const body of bodies) {
      inspect(body, o, s, known, fail, found)
    }
    if (o.kind === 'graft') {
      joinedIn(tree, bodies, fns, o, s, found)
    }
    readsIn(tree, bodies, sigs, o, found)
    if (!privileged(o)) {
      foreignIn(lib, tree, bytes, file, path, o, s, foreign)
    }
  }
  // The analytical contracts, read after every migration, as `cella
  // migrate` applies them: what a later migration binds, as a core
  // graft binds a core feat's owning circle, holds for a contract.
  const contracts = []
  for (const o of owners(repo, apps)) {
    const s = scope(o)
    if (o.kind === 'feat') {
      found.queries.set(o.name, queried(repo, o))
    }
    // What the owner's migrations leave writing or triggering on a table
    // it does not own, by key, file by file: a later file's drop or
    // replacement takes a trigger or a function away.
    const foreign = new Map()
    s.triggers = new Set()
    for (const file of namedIn(repo, o.dir, '.sql')) {
      file === CONTRACT ? contracts.push({ o, s }) : one(o, s, file, foreign)
    }
    if (o.kind === 'graft') {
      driven(repo, lib, o, s, found)
    }
    found.foreign.push(...foreign.values())
  }
  for (const { o, s } of contracts) {
    const foreign = new Map()
    one(o, s, CONTRACT, foreign)
    found.foreign.push(...foreign.values())
  }
  return errors
}

// The schemas a string in the SQL of `apps` may name, `'x.y(jsonb)'`,
// for the check to judge as a reference: the notary's, and at each node
// its feats', its grafts', its core feats' and its core grafts'.
export function knownOf(repo, apps) {
  const known = new Set(['cella'])
  for (const node of tree(repo).nodes.keys()) {
    if (!apps.some((a) => node === a || node.startsWith(`${a}/`))) {
      continue
    }
    childrenOf(repo, node).forEach((k) => known.add(basename(k)))
    slices(join(node, 'grafts'), repo).forEach((g) => known.add(schemaOf(g)))
    slices(join(node, 'core', 'feats'), repo).forEach((f) => known.add(f))
    slices(join(node, 'core', 'grafts'), repo).forEach((g) => known.add(schemaOf(g)))
  }
  return known
}

// What the SQL check reads beside the SQL, a slice's TypeScript among it,
// by its file's ending: the key of its facts holds these files' text, and
// every other file's path alone.
const READ = /\.(sql|ts|toml|json)$/
const TOOLS = dirname(fileURLToPath(import.meta.url))
const PARSER = createRequire(import.meta.url)('libpg-query/package.json').version

// The facts' key: the hash of the tools, the parser's version, `apps`, and
// every file of theirs the repository holds, by its path and, where the
// check reads it, its text.
function keyOf(repo, apps) {
  const h = createHash('sha256')
  for (const f of readdirSync(TOOLS).filter((f) => f.endsWith('.mjs')).sort()) {
    h.update(`${f}\0`).update(readFileSync(join(TOOLS, f))).update('\0')
  }
  h.update(`${PARSER}\0${apps.join('\0')}\0`)
  for (const app of apps) {
    for (const f of files(repo, app)) {
      h.update(`${f}\0`)
      if (READ.test(f)) {
        h.update(readFileSync(join(repo, f))).update('\0')
      }
    }
  }
  return h.digest('hex')
}

// The one run of the SQL check over `apps` a run of the checks takes, its
// refusals and the facts it found: the feat check, `cella check public` and
// `cella check flows` each read these, and none parses the SQL again. In a
// work tree it is kept under the ignored `.data/`, by its key, so the next
// process to ask for the same tree reads it back; any other tree, as a
// tool's test builds, is checked again each time its files differ. Each
// caller gets its own copy, so what one adds to it no other sees.
const runs = new Map()
export async function facts(repo, apps = ['apps/org']) {
  const key = keyOf(repo, apps)
  if (!runs.has(key)) {
    const file = join(repo, '.data', 'sql-facts.v8')
    let saved = null
    if (kept(repo) && existsSync(file)) {
      try {
        const buffer = readFileSync(file)
        saved = deserialize(buffer).key === key ? buffer : null
      } catch {
        saved = null
      }
    }
    if (!saved) {
      const found = { powers: [], guards: [], cites: [], stances: [], puts: [], personal: [], impersonal: [], columns: [], foreign: [], follows: [] }
      const errors = await checkSql(repo, apps, knownOf(repo, apps), found)
      delete found.parse
      saved = serialize({ key, errors, found })
      if (kept(repo)) {
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(`${file}.${process.pid}`, saved)
        renameSync(`${file}.${process.pid}`, file)
      }
    }
    runs.set(key, saved)
  }
  const { errors, found } = deserialize(runs.get(key))
  found.parse = lib.parseSync
  return { errors, found }
}

// A table outside the owner's schema and the notary's: a feat's, a
// lower-order graft's, a parent feat's, another core library's.
const foreignTable = (rv, s) => rv?.schemaname && rv.schemaname !== s.own && rv.schemaname !== 'cella'

// The tables a statement tree writes, its data-modifying CTEs among them.
function written(tree) {
  const out = []
  walk(tree, (key, n) => {
    if (['InsertStmt', 'UpdateStmt', 'DeleteStmt', 'MergeStmt'].includes(key)) {
      out.push(n.relation)
    }
    if (key === 'TruncateStmt') {
      out.push(...(n.relations ?? []).map((r) => r.RangeVar))
    }
  })
  return out
}

// One file's foreign writes and triggers, applied to what the owner's
// earlier files left: a trigger on another's table, a function whose body
// writes one, a statement the migration itself runs on one. Dropping the
// trigger or the function, or replacing the function, takes its entries
// away.
function foreignIn(lib, tree, bytes, file, path, o, s, foreign) {
  const add = (what) => foreign.set(what, { owner: o.name ?? o.lib, what, path })
  const drop = (prefix) => [...foreign.keys()].filter((k) => k.startsWith(prefix)).forEach((k) => foreign.delete(k))
  const fnKey = (parts) => `${parts.join('.')}()`
  for (const { stmt, stmt_location: at = 0, stmt_len: len = 0 } of tree.stmts ?? []) {
    const [type, b] = Object.entries(stmt)[0]
    if (type === 'CreateTrigStmt') {
      if (foreignTable(b.relation, s)) {
        s.triggers.add(`${b.relation.schemaname}.${b.relation.relname}.${b.trigname}`)
        add(`trigger ${b.trigname} on ${b.relation.schemaname}.${b.relation.relname}`)
      }
    } else if (type === 'DropStmt' && b.removeType === 'OBJECT_TRIGGER') {
      for (const obj of b.objects ?? []) {
        const [schema, table, name] = strings(obj.List?.items)
        foreign.delete(`trigger ${name} on ${schema}.${table}`)
      }
    } else if (type === 'DropStmt' && ['OBJECT_FUNCTION', 'OBJECT_PROCEDURE'].includes(b.removeType)) {
      for (const obj of b.objects ?? []) {
        drop(`${fnKey(strings(obj.ObjectWithArgs?.objname))} writes `)
      }
    } else if (type === 'CreateFunctionStmt') {
      const name = fnKey(strings(b.funcname))
      drop(`${name} writes `)
      const opt = (k) => b.options?.find((x) => x.DefElem.defname === k)?.DefElem.arg
      const lang = opt('language')?.String?.sval
      const as = strings(opt('as')?.List?.items)[0]
      const bodies = lang === 'sql' && as
        ? [lib.parseSync(as)]
        : lang === 'plpgsql' ? plpgsql(bytes.subarray(at, len ? at + len : undefined).toString()) : []
      for (const rv of bodies.flatMap(written).filter((rv) => foreignTable(rv, s))) {
        add(`${name} writes ${rv.schemaname}.${rv.relname}`)
      }
    } else {
      for (const rv of written(stmt).filter((rv) => foreignTable(rv, s))) {
        add(`${file} writes ${rv.schemaname}.${rv.relname}`)
      }
    }
  }
}

// A slice's SQL sits in its pg driver, `server/drivers/pg/`, and a sql/
// directory only in an app's core and its libraries', the notary's, or
// beside an extension's control file, its install and upgrade scripts,
// `<extension>--<version>.sql` and `<extension>--<from>--<to>.sql`, which
// Postgres runs and no migration does. A .sql file sits directly in one of
// those: anywhere else no check reads it, and it is refused.
const extension = (repo, dir) =>
  namedIn(repo, dirname(dir), '.control').length > 0 &&
  entries(repo, dir).every((f) => /^[a-z_]+--[0-9a-z.-]+\.sql$/.test(f))

export function placed(repo, apps) {
  const dirs = new Set(owners(repo, apps).map((o) => o.dir))
  const errors = []
  // A plugin holds no memory, so no SQL sits anywhere in it, in a sql/
  // directory or not (architecture/grafts.md, "Graft or plugin").
  const inPlugin = (path) => {
    const m = path.match(/^(.*)\/plugins\/[^/]+\//)
    return Boolean(m) && isNode(repo, m[1])
  }
  const noSql = (path) => `${path}: a plugin holds no SQL; a tie that must remember is a graft, in grafts/ (architecture/grafts.md, "Graft or plugin")`
  const visit = (dir) => {
    for (const name of entries(repo, dir)) {
      const path = join(dir, name)
      const folder = isFolder(repo, path)
      if (!folder && name.endsWith('.sql') && basename(dir) !== 'sql' && !dirs.has(dir)) {
        errors.push(inPlugin(path) ? noSql(path) : `${path}: a slice's SQL sits in its pg driver, ${PG}/, where the SQL check reads it (architecture/package.md, "Laid out")`)
      }
      if (!folder) {
        continue
      }
      if (name === 'sql' && inPlugin(`${path}/`)) {
        errors.push(noSql(path))
      } else if (name === 'sql' && !dirs.has(path) && !extension(repo, path)) {
        errors.push(`${path}: a slice's folders are its layers, its SQL in its pg driver, ${PG}/, and a sql/ directory sits only in an app's core/ or beside an extension's control file (architecture/package.md, "Laid out")`)
      }
      visit(path)
    }
  }
  apps.forEach(visit)
  return errors
}

export const schemaName = schemaOf
