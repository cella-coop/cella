// cella registry: writes the shell's registry from a coop's `app.toml`,
// or with --check makes it in memory and fails where a file differs. The
// registry is the composition root's generated half above core: the
// client's `apps/org/core/shells/web/src/lib/feats/registry.ts`, every
// installed slice's app, and the server's `lib/server/feats/registry.ts`, every
// installed slice's slice, each list in the order `app.toml` names them;
// a slice's contract may also export parts of it as namespaces (`export
// * as seats from './seats.ts'`), each a slice or an app of its own,
// written right after it, and its api may export its slice as a function
// of the shell's analytics port, which the registry calls with it. Beside
// them each lists its plugins, `plugins`: every plugin of `plugins/`
// whose owner and host it installs, the client its `./app`'s `tie` and
// the server its `./api`'s `plugin`, and none whose feats it does not
// install every one of (architecture.md, "How a plugin acts"). It
// also writes the plugin barrels, `@cella/plugin` in core/registry/ts:
// for each plugin whose two feats it installs, `<owner>-<host>/client`,
// the owner's plugs and the host's sockets, and `/server`, the owner's
// api and the host's public domain events; none where it builds none,
// and --check refuses a barrel it no longer makes. And it writes the
// coop's jurisdiction record, its `[jurisdiction]`, as `RECORD`, which
// `cella migrate` writes into the database, and its base currency into
// each library that reads it (`BASES`), refusing an `app.toml` whose
// record names no country, an unknown currency or a fiscal year no year
// starts; and each installed slice's data for the record's jurisdiction,
// its `models/jurisdictions/<code>.ts` read as syntax and never run, the
// levels the record names merged, as `DATA`, which `cella migrate` writes
// too, refusing a file that holds anything but type imports and a
// default export of literals, or a level outside its country; and the
// feats it names, as `BUILT`, which `cella migrate` holds the feats a
// database installed to, refusing one installing a feat the list lacks. With
// `--view <code>` it writes nothing and prints the registry's view of a
// jurisdiction, its pack: what each installed slice holds for it, level by
// level. Before
// it writes, it refuses an `app.toml` that names a feat or a graft the
// tree does not hold, or one twice, leaves out a feat its `feat.toml`
// marks `builtin`, names a graft without every feat it joins, or leaves
// out a graft whose feats it installs every one of
// (_corpus/doc/architecture.md, "IV. Composition").
//
//   node tools/registry.mjs [--check] [--app <app.toml>] [--view <code>] [<repo>]

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { parse as parseToml } from 'smol-toml'
import { slices } from './slices.mjs'

export const CLIENT = 'apps/org/core/shells/web/src/lib/feats/registry.ts'
export const SERVER = 'apps/org/core/shells/web/src/lib/server/feats/registry.ts'
export const BARRELS = 'apps/org/core/registry/ts'
// The base currency each library reads, generated from `app.toml`'s
// `[jurisdiction]` as the notary's `cella.base()` reads it from the record
// `cella migrate` writes from the same table.
export const BASES = ['apps/org/core/libs/db/ts/src/jurisdiction.ts', 'apps/org/core/libs/ui/ts/src/models/jurisdiction.ts']
// The record itself, which `cella migrate` writes into `cella.jurisdiction`,
// so a database holds the jurisdiction of the build its registry made.
export const RECORD = 'apps/org/core/notary/jurisdiction.json'
// Each installed slice's data for the record's jurisdiction, its
// `models/jurisdictions/<code>.ts`, which `cella migrate` writes into
// `cella.jurisdiction_data` (architecture.md, "Jurisdictions in the feats").
export const DATA = 'apps/org/core/notary/jurisdiction-data.json'
// The feats the build carries, those `app.toml` names, against which
// `cella migrate` holds the feats the database installed
// (architecture.md, "IV. Composition").
export const BUILT = 'apps/org/core/feats/circle/built.json'
// The modes the notary rounds money by, as `cella.rounding_modes()` names
// them, the first the one a record names none.
export const ROUNDINGS = ['half-away-from-zero', 'half-even', 'toward-zero', 'away-from-zero']
const RESERVED = new Set(['import', 'export', 'default', 'function', 'class', 'const', 'let', 'new', 'delete', 'in', 'for', 'if', 'do', 'case', 'switch', 'return', 'with', 'void', 'var', 'this', 'try', 'catch'])

// What an `app.toml` holds: the coop's name, two lists of strings, each
// over any number of lines, and its jurisdiction record, a table.
export function parse(text) {
  const bare = text.replace(/#.*$/gm, '')
  const list = (key) => {
    const m = bare.match(new RegExp(`^${key}\\s*=\\s*\\[([^\\]]*)\\]`, 'm'))
    return m ? [...m[1].matchAll(/"([^"]*)"/g)].map((s) => s[1]) : []
  }
  const jurisdiction = parseToml(text).jurisdiction
  return {
    coop: bare.match(/^coop\s*=\s*"([^"]*)"/m)?.[1] ?? '',
    feats: list('feats'),
    grafts: list('grafts'),
    jurisdiction: jurisdiction ? { ...jurisdiction } : null,
  }
}

// What one layer of a package exports to the shell: its own (`slice` or
// `app`, `const` or, for a slice, `port`, a function of the analytics
// port) and its namespace parts, each holding its own of the same name.
export function contract(index, own) {
  const text = readFileSync(index, 'utf8')
  const mine = (t) =>
    new RegExp(`export\\s+const\\s+${own}\\b`).test(t) || new RegExp(`export\\s*\\{[^}]*\\b${own}\\b(?!\\s+as)[^}]*\\}`).test(t)
  const main = mine(text) ? 'const' : own === 'slice' && /export\s+function\s+slice\s*\(/.test(text) ? 'port' : null
  const parts = [...text.matchAll(/export\s+\*\s+as\s+(\w+)\s+from\s+'(\.[^']+)'/g)]
    .filter((m) => existsSync(join(dirname(index), m[2])) && mine(readFileSync(join(dirname(index), m[2]), 'utf8')))
    .map((m) => m[1])
  return main || parts.length ? { main, parts } : null
}

// A plugin's package, where it has one: its name, its tie and its effects.
function plugin(dir) {
  const file = join(dir, 'package.json')
  if (!existsSync(file)) {
    return null
  }
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  const layer = (key, own) => (typeof manifest.exports?.[key] === 'string' ? contract(join(dir, manifest.exports[key]), own)?.main === 'const' : false)
  return { name: manifest.name, app: layer('./app', 'tie'), api: layer('./api', 'plugin') }
}

// A slice's package, where it has one: its name and its two layers.
function pkg(dir) {
  const file = join(dir, 'package.json')
  if (!existsSync(file)) {
    return null
  }
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  const layer = (key, own) => (manifest.exports?.[key] ? contract(join(dir, manifest.exports[key]), own) : null)
  // The host's sockets, as its models export them; and whether the owner
  // shares plugs.
  const models = typeof manifest.exports?.['./models'] === 'string' ? join(dir, manifest.exports['./models']) : null
  const sockets = models ? [...socketsOf(models)] : []
  return { name: manifest.name, api: layer('./api', 'slice'), app: layer('./app', 'app'), bindings: Boolean(manifest.exports?.['./bindings']), sockets: [...new Set(sockets)].sort() }
}

// The sockets a module exports, by the names it exports them under: each
// `socket(…)` it declares or imports from a module beside it, exported
// where it declares it or by a local `export { a as b }`, and those of the modules it re-exports, all of a
// module's by `export *` and the ones it names by `export { … } from`.
export function socketsOf(file, seen = new Set()) {
  const out = new Set()
  if (seen.has(file) || !existsSync(file)) {
    return out
  }
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  const declared = new Set([...text.matchAll(/(?:^|\n)\s*(?:export\s+)?const\s+(\w+)\s*(?::[^=\n]*)?=\s*socket\b/g)].map((m) => m[1]))
  // A socket imported from a module beside it, under the name it binds.
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/g)) {
    const there = socketsOf(join(dirname(file), m[2]), seen)
    for (const [name, as = name] of m[1].split(',').map((x) => x.trim().replace(/^type\s+/, '').split(/\s+as\s+/)).filter((x) => x[0])) {
      if (there.has(name)) {
        declared.add(as)
      }
    }
  }
  for (const m of text.matchAll(/(?:^|\n)\s*export\s+const\s+(\w+)\s*(?::[^=\n]*)?=\s*socket\b/g)) {
    out.add(m[1])
  }
  const named = (list) => list.split(',').map((x) => x.trim().replace(/^type\s+/, '').split(/\s+as\s+/)).filter((x) => x[0])
  for (const m of text.matchAll(/export\s*\{([^}]*)\}(\s*from\s*['"](\.[^'"]+)['"])?/g)) {
    const from = m[3] ? socketsOf(join(dirname(file), m[3]), seen) : declared
    for (const [name, as = name] of named(m[1])) {
      if (from.has(name)) {
        out.add(as)
      }
    }
  }
  for (const m of text.matchAll(/export\s*\*\s*from\s*['"](\.[^'"]+)['"]/g)) {
    socketsOf(join(dirname(file), m[1]), seen).forEach((n) => out.add(n))
  }
  seen.delete(file)
  return out
}

// Every file below a directory, its own packages' modules left out.
const files = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.name !== 'node_modules')
        .flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : [join(dir, d.name)]))
        .sort()
    : []

// The org app's feats and grafts above core, as the tree holds them: a
// folder of installed modules alone, as a slice folded away leaves, is
// none (slices.mjs).
export function read(repo) {
  const root = join(repo, 'apps/org')
  const feats = new Map()
  for (const name of slices(join(root, 'feats'))) {
    const toml = join(root, 'feats', name, 'feat.toml')
    if (existsSync(toml)) {
      const builtin = /^builtin\s*=\s*true\s*$/m.test(readFileSync(toml, 'utf8'))
      feats.set(name, { builtin, pkg: pkg(join(root, 'feats', name)) })
    }
  }
  const grafts = new Map(slices(join(root, 'grafts')).map((name) => [name, { pkg: pkg(join(root, 'grafts', name)) }]))
  const plugins = slices(join(root, 'plugins'))
  const ties = new Map(plugins.map((name) => [name, plugin(join(root, 'plugins', name, 'ts'))]))
  // The public ops, the domain events a host lets a plugin hook.
  const file = join(repo, 'apps/org/public.json')
  const events = existsSync(file) ? Object.keys(JSON.parse(readFileSync(file, 'utf8'))).sort() : []
  return { feats, grafts, plugins, ties, events }
}

const alias = (name) => {
  const camel = name.replace(/-(\w)/g, (_, c) => c.toUpperCase())
  return RESERVED.has(camel) ? `${camel}s` : camel
}
const capital = (s) => s[0].toUpperCase() + s.slice(1)

// The registry `app` makes of `tree`: what it refuses, each naming what
// would fix it, and, where it refuses nothing, the two files' text.
export function registry(tree, app, from = 'apps/org/app.toml') {
  const errors = []
  const seen = new Set()
  for (const [kind, names, held] of [
    ['feat', app.feats, tree.feats],
    ['graft', app.grafts, tree.grafts],
  ]) {
    for (const name of names) {
      if (seen.has(name)) {
        errors.push(`${from} names ${name} twice: name it once`)
      } else if (!held.has(name)) {
        errors.push(
          `${from} names the ${kind} ${name}, which apps/org/${kind}s/ does not hold: remove it${kind === 'feat' ? ', or name a feat above core, since core is built always' : ''}`,
        )
      }
      seen.add(name)
    }
  }
  const installed = new Set(app.feats.filter((f) => tree.feats.has(f)))
  for (const [name, feat] of tree.feats) {
    if (feat.builtin && !installed.has(name)) {
      errors.push(`${name} is builtin, in every coop's build: add it to ${from}'s feats`)
    }
  }
  for (const name of app.grafts.filter((g) => tree.grafts.has(g))) {
    const lacking = name.split('-').filter((f) => !installed.has(f))
    if (lacking.length) {
      errors.push(`the graft ${name} joins ${lacking.join(' and ')}, which ${from} does not install: install ${lacking.length > 1 ? 'them' : 'it'}, or remove the graft`)
    }
  }
  const named = new Set(app.grafts)
  for (const name of tree.grafts.keys()) {
    if (!named.has(name) && name.split('-').every((f) => installed.has(f))) {
      errors.push(`the graft ${name} joins ${name.split('-').join(', ')}, every one installed, and ${from} leaves it out: add it to its grafts`)
    }
  }
  if (errors.length) {
    return { errors }
  }
  const slices = [...app.feats.map((f) => tree.feats.get(f)), ...app.grafts.map((g) => tree.grafts.get(g))]
  const names = [...app.feats, ...app.grafts]
  const plugged = built(tree, installed)
  const file = (layer, own, type, from_, [held, plug]) => {
    const imports = []
    const entries = []
    let port = false
    slices.forEach((s, i) => {
      const c = s.pkg?.[layer]
      if (!c) {
        return
      }
      const a = alias(names[i])
      const specs = [...(c.main ? [`${own} as ${a}`] : []), ...c.parts.map((p) => `${p} as ${a}${capital(p)}`)]
      imports.push(`import { ${specs.join(', ')} } from '${s.pkg.name}/${layer}'`)
      if (c.main === 'port') {
        port = true
        entries.push(`${a}(port)`)
      } else if (c.main) {
        entries.push(a)
      }
      entries.push(...c.parts.map((p) => `${a}${capital(p)}.${own}`))
    })
    // The plugins whose owner and host it installs, each its side.
    const ties = plugged.filter((name) => tree.ties?.get(name)?.[layer])
    for (const name of ties) {
      imports.push(`import { ${plug} as ${alias(name)} } from '${tree.ties.get(name).name}/${layer}'`)
    }
    return [
      `// Generated by \`cella registry\` from ${from}, ${app.coop}'s build: never`,
      '// edit it by hand (_corpus/doc/architecture.md, "IV. Composition").',
      `import type { ${[type, held].sort().join(', ')} } from '${from_}'`,
      ...(port ? ["import { port } from '../analytics.ts'"] : []),
      ...imports,
      '',
      `export const installed: ${type}[] = [`,
      ...entries.map((e) => `  ${e},`),
      ']',
      '',
      '// The plugins whose owner and host it installs (_corpus/doc/architecture.md,',
      '// "How a plugin acts").',
      `export const plugins: readonly ${held}[] = Object.freeze([${ties.map(alias).join(', ')}])`,
      '',
    ].join('\n')
  }
  return {
    errors,
    client: file('app', 'app', 'App', '@cella/org-ui', ['Tie', 'tie']),
    server: file('api', 'slice', 'Slice', '@cella/org-db', ['Plugin', 'plugin']),
    barrels: barrels(tree, installed, from, app.coop),
  }
}

// The plugins a coop builds: each of `plugins/`, named by two feats, whose
// owner and host it installs, each with its package.
const built = (tree, installed) => (tree.plugins ?? []).filter((t) => t.split('-').length === 2 && t.split('-').every((f) => installed.has(f) && tree.feats.get(f)?.pkg))

// The plugin barrels, the package `@cella/plugin` in BARRELS: for each
// plugin whose owner and host the coop installs, `<owner>-<host>/client`,
// the owner's plugs and the host's sockets, and `/server`, the owner's
// api and the host's public domain events; all a plugin imports of its
// feats (architecture.md, "How a plugin acts"). None where no plugin is
// built.
export function barrels(tree, installed, from = 'apps/org/app.toml', coop = '') {
  const out = new Map()
  const plugged = built(tree, installed)
  if (!plugged.length) {
    return out
  }
  const head = (what) => [
    `// Generated by \`cella registry\` from ${from}, ${coop}'s build: never edit`,
    `// it by hand. ${what} (_corpus/doc/architecture.md, "How a plugin acts").`,
  ]
  const exports = {}
  const dependencies = {}
  for (const name of plugged) {
    const [owner, host] = name.split('-').map((f) => tree.feats.get(f).pkg)
    dependencies[owner.name] = 'workspace:*'
    dependencies[host.name] = 'workspace:*'
    exports[`./${name}/client`] = `./src/${name}/client.ts`
    exports[`./${name}/server`] = `./src/${name}/server.ts`
    const events = (tree.events ?? []).filter((op) => op.startsWith(`${name.split('-')[1]}:`))
    out.set(`src/${name}/client.ts`, [
      ...head(`The plugin ${name}'s client side: its owner's plugs and its host's sockets.`),
      ...(owner.bindings ? [`export * from '${owner.name}/bindings'`] : []),
      ...(host.sockets.length ? [`export { ${host.sockets.join(', ')} } from '${host.name}/models'`] : []),
      ...(owner.bindings || host.sockets.length ? [] : ['export {}']),
      '',
    ].join('\n'))
    out.set(`src/${name}/server.ts`, [
      ...head(`The plugin ${name}'s server side: its owner's api and its host's public domain events.`),
      ...(owner.api?.main ? [`export { slice as owner } from '${owner.name}/api'`] : []),
      `export const events = [${events.map((e) => `'${e}'`).join(', ')}] as const`,
      '',
    ].join('\n'))
  }
  const manifest = { name: '@cella/plugin', private: true, type: 'module', exports, dependencies: Object.fromEntries(Object.entries(dependencies).sort()) }
  out.set('package.json', `${JSON.stringify(manifest, null, 2)}\n`)
  return out
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const at = args.indexOf('--app')
  const viewing = args.indexOf('--view')
  const rest = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1) && (viewing < 0 || i !== viewing + 1))
  const repo = rest[0] ?? process.cwd()
  const path = at >= 0 ? args[at + 1] : join(repo, 'apps/org/app.toml')
  if (!path || !existsSync(path)) {
    console.error(`registry: no app.toml at ${path ?? '(none given)'}`)
    process.exit(1)
  }
  const shown = relative(repo, path).startsWith('..') ? path : relative(repo, path)
  const app = parse(readFileSync(path, 'utf8'))
  // The registry's view of a jurisdiction, its pack: what each installed
  // slice holds for the country, its levels as its file writes them. It
  // writes nothing.
  if (viewing >= 0) {
    const country = args[viewing + 1]
    if (!country || !/^[A-Z]{2}$/.test(country)) {
      console.error(`registry: --view names ${country ?? 'nothing'}: name a country by its ISO 3166-1 code, FR`)
      process.exit(1)
    }
    const view = held(repo, app, country)
    for (const e of view.errors) {
      console.error(`registry: ${e}`)
    }
    console.log(JSON.stringify(view.levels, null, 2))
    process.exit(view.errors.length ? 1 : 0)
  }
  const made = registry(read(repo), app, shown)
  made.errors.push(...judged(app.jurisdiction, shown, currencies(repo)))
  const data = jurisdictionData(repo, app)
  made.errors.push(...data.errors)
  const currency = app.jurisdiction?.currency
  if (made.errors.length) {
    for (const e of made.errors) {
      console.error(`registry: ${e}`)
    }
    console.error(`registry: ${made.errors.length} refusal(s); the shell is built from what app.toml installs`)
    process.exit(1)
  }
  const made_ = [
    [CLIENT, made.client],
    [SERVER, made.server],
    ...[...made.barrels].map(([rel, text]) => [join(BARRELS, rel), text]),
    ...BASES.map((rel) => [rel, based(currency, app.jurisdiction?.rounding ?? ROUNDINGS[0], shown, app.jurisdiction?.country)]),
    [RECORD, recordOf(app.jurisdiction)],
    [DATA, `${JSON.stringify(data.data, null, 2)}\n`],
    [BUILT, builtOf(app.feats)],
  ]
  // A barrel no plugin it builds makes any more.
  const gone = files(join(repo, BARRELS))
    .map((f) => relative(repo, f))
    .filter((rel) => !made_.some(([r]) => r === rel))
  if (check) {
    const stale = made_.filter(([rel, text]) => !existsSync(join(repo, rel)) || readFileSync(join(repo, rel), 'utf8') !== text)
    for (const [rel] of stale) {
      console.error(`registry: ${rel} is not what ${shown} makes: run \`cella registry\``)
    }
    for (const rel of gone) {
      console.error(`registry: ${rel} is a barrel ${shown} does not make: run \`cella registry\``)
    }
    if (stale.length || gone.length) {
      process.exit(1)
    }
    console.log(`registry: ${shown} makes the registry the shell holds`)
  } else {
    for (const [rel, text] of made_) {
      mkdirSync(dirname(join(repo, rel)), { recursive: true })
      writeFileSync(join(repo, rel), text)
    }
    for (const rel of gone) {
      rmSync(join(repo, rel))
    }
    console.log(`registry: wrote ${made_.map(([rel]) => rel).join(', ')} from ${shown}${gone.length ? `, and removed ${gone.join(', ')}` : ''}`)
  }
}

// A library's base currency, as `app.toml`'s jurisdiction names it, its
// rounding mode and its country.
export function based(currency, rounding, shown, country) {
  return [
    `// Generated by \`cella registry\` from ${shown}'s [jurisdiction]; do not edit.`,
    "// The coop's base currency, which a document carries unless it says",
    "// otherwise, as the notary's `cella.base()` reads it from the",
    '// jurisdiction record `cella migrate` writes from the same table.',
    `export const base = '${currency}'`,
    "// The mode it rounds money by to a whole minor unit, as the notary's",
    '// `cella.rounding()` reads it.',
    `export const rounding = '${rounding}'`,
    "// Its country, by its ISO 3166-1 code, as the record names it.",
    `export const country = '${country}'`,
    '',
  ].join('\n')
}

// The codes the notary's `cella.currency` holds, read from its surface.
export function currencies(repo) {
  const surface = readFileSync(join(repo, 'apps/org/core/notary/rs/src/surface.rs'), 'utf8')
  const table = surface.slice(surface.indexOf('INSERT INTO cella.currency'), surface.indexOf('REVOKE ALL ON cella.currency'))
  return new Set(table.match(/'[A-Z]{3}'/g)?.map((c) => c.slice(1, -1)) ?? [])
}

// What is wrong with an `app.toml`'s jurisdiction record, each refusal
// naming what would fix it: a country by ISO 3166-1 alpha-2, a state or
// province by ISO 3166-2 within it, a base currency the notary holds,
// and a fiscal year starting on a day every year has.
export function judged(j, shown, held) {
  if (!j) {
    return [`${shown} names no [jurisdiction]: name the coop's, with its country and base currency`]
  }
  const out = []
  if (typeof j.country !== 'string' || !/^[A-Z]{2}$/.test(j.country)) {
    out.push(`${shown}'s [jurisdiction] country is ${j.country ?? 'missing'}: name it by its ISO 3166-1 code, FR`)
  }
  if (j.subdivision !== undefined && (typeof j.subdivision !== 'string' || !/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(j.subdivision) || !j.subdivision.startsWith(`${j.country}-`))) {
    out.push(`${shown}'s [jurisdiction] subdivision is ${j.subdivision}: name the state or province by its ISO 3166-2 code, the country's code first`)
  }
  if (j.locality !== undefined && (typeof j.locality !== 'string' || !j.locality)) {
    out.push(`${shown}'s [jurisdiction] locality is empty: name it, or leave it out`)
  }
  if (typeof j.currency !== 'string' || !held.has(j.currency)) {
    out.push(`${shown}'s [jurisdiction] currency is ${j.currency ?? 'missing'}: name the coop's base currency by an ISO 4217 code the notary holds, EUR`)
  }
  if (j.rounding !== undefined && !ROUNDINGS.includes(j.rounding)) {
    out.push(`${shown}'s [jurisdiction] rounding is ${j.rounding}: name one of ${ROUNDINGS.join(', ')}, or leave it out for half-away-from-zero`)
  }
  const [, month, day] = String(j.fiscal_year ?? '01-01').match(/^(\d{2})-(\d{2})$/) ?? []
  const days = month ? new Date(Date.UTC(2001, Number(month), 0)).getUTCDate() : 0
  if (!month || Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > days) {
    out.push(`${shown}'s [jurisdiction] fiscal_year is ${j.fiscal_year}: name the day it starts as "MM-DD", one every year has`)
  }
  return out
}

// The models folder of an installed slice's package, where it has one.
function modelsOf(repo, name) {
  for (const dir of [`apps/org/feats/${name}`, `apps/org/grafts/${name}`]) {
    const file = join(repo, dir, 'package.json')
    const models = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).exports?.['./models'] : null
    if (typeof models === 'string') {
      return dirname(join(repo, dir, models))
    }
  }
  return null
}

// What each installed slice holds for a country, by slice, its levels as
// its `models/jurisdictions/<code>.ts` writes them, or why a file is
// refused. The file is read, never run: it holds type imports and one
// default export of literals alone, strings, numbers, booleans, null, and
// arrays and objects of them, which may be `as const` or `satisfies`
// its shape, keyed by level: the country by its ISO 3166-1 code, whole; a
// state or province by its ISO 3166-2 code; a locality by its law's name
// after its state's or its country's code and a slash. A slice holding
// no file for the country holds nothing; a file holding anything else, a
// level outside the country or none for the country itself, is refused,
// naming what.
export function held(repo, app, country) {
  const errors = []
  const levels = {}
  for (const name of [...app.feats, ...app.grafts]) {
    const models = modelsOf(repo, name)
    const file = models && join(models, 'jurisdictions', `${country.toLowerCase()}.ts`)
    if (!file || !existsSync(file)) {
      continue
    }
    const shown = relative(repo, file)
    const read = literal(shown, readFileSync(file, 'utf8'))
    if (read.error) {
      errors.push(read.error)
      continue
    }
    const keys = Object.keys(read.value)
    const outside = keys.find((k) => !levelOf(k, country))
    if (outside !== undefined) {
      errors.push(`${shown} sets the level ${outside}, which is not ${country}, a state or province of it by its ISO 3166-2 code, or a locality after either and a slash`)
      continue
    }
    if (!keys.includes(country)) {
      errors.push(`${shown} sets nothing for ${country} itself: give the country its data whole, the levels under it what they change`)
      continue
    }
    levels[name] = read.value
  }
  return { errors, levels }
}

// Whether a key names a level of a country: the country, a state or
// province of it, or a locality after either.
function levelOf(key, country) {
  return key === country || new RegExp(`^${country}-[A-Z0-9]{1,3}$`).test(key) || new RegExp(`^${country}(-[A-Z0-9]{1,3})?/[^/]+$`).test(key)
}

// The levels a jurisdiction record names, the country's first: the
// country, its state or province where it names one, and its locality
// after the state's code, or the country's where it names none.
export function levelsOf(j) {
  return [j.country, ...(j.subdivision ? [j.subdivision] : []), ...(j.locality ? [`${j.subdivision ?? j.country}/${j.locality}`] : [])]
}

// Each installed slice's data for the record's jurisdiction: the levels
// its record names merged, the most specific that sets a value winning.
export function jurisdictionData(repo, app) {
  const j = app.jurisdiction
  if (typeof j?.country !== 'string' || !/^[A-Z]{2}$/.test(j.country)) {
    return { errors: [], data: {} }
  }
  const { errors, levels } = held(repo, app, j.country)
  const data = {}
  for (const [name, by] of Object.entries(levels)) {
    data[name] = levelsOf(j).reduce((acc, level) => (by[level] === undefined ? acc : merged(acc, by[level])), {})
  }
  return { errors, data }
}

// `over` set on `under`: objects merged key by key, any other value
// replaced whole.
function merged(under, over) {
  const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  if (!object(under) || !object(over)) {
    return over
  }
  const out = { ...under }
  for (const [k, v] of Object.entries(over)) {
    out[k] = k in under ? merged(under[k], v) : v
  }
  return out
}

// What a data file's source exports by default, read from its syntax, or
// why it is no plain data.
export function literal(shown, text) {
  const ts = createRequire(import.meta.url)('typescript')
  const sf = ts.createSourceFile(shown, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const at = (node) => `${shown}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`
  const plain = ': jurisdiction data is plain data, its type imported alone and its default export literals'
  // A file that does not parse is refused, never read from the tree the
  // parser recovered.
  const broken = sf.parseDiagnostics?.[0]
  if (broken) {
    const line = sf.getLineAndCharacterOfPosition(broken.start ?? 0).line + 1
    return { error: `${shown}:${line} does not parse, ${ts.flattenDiagnosticMessageText(broken.messageText, ' ')}${plain}` }
  }
  let value
  let found = false
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && st.importClause?.isTypeOnly) {
      continue
    }
    if (ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st)) {
      continue
    }
    if (ts.isExportAssignment(st) && !st.isExportEquals && !found) {
      found = true
      const read = valueOf(ts, st.expression)
      if (read.bad) {
        return { error: `${at(read.bad)} ${read.bad.getText(sf).slice(0, 40)} is no literal${plain}` }
      }
      if (!read.value || typeof read.value !== 'object' || Array.isArray(read.value)) {
        return { error: `${at(st)} exports no object by default${plain}` }
      }
      value = read.value
      continue
    }
    return { error: `${at(st)} holds ${st.getText(sf).split('\n')[0].slice(0, 40)}${plain}` }
  }
  return found ? { value } : { error: `${shown} exports no object by default${plain}` }
}

// A literal expression's value, or the node that is none.
function valueOf(ts, node) {
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) {
    return valueOf(ts, node.expression)
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return { value: node.text }
  }
  if (ts.isNumericLiteral(node)) {
    return { value: Number(node.text) }
  }
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) {
    return { value: -Number(node.operand.text) }
  }
  if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) {
    return { value: node.kind === ts.SyntaxKind.TrueKeyword }
  }
  if (node.kind === ts.SyntaxKind.NullKeyword) {
    return { value: null }
  }
  if (ts.isArrayLiteralExpression(node)) {
    const out = []
    for (const e of node.elements) {
      const read = valueOf(ts, e)
      if (read.bad) {
        return read
      }
      out.push(read.value)
    }
    return { value: out }
  }
  if (ts.isObjectLiteralExpression(node)) {
    const out = {}
    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop) || !(ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) || ts.isNumericLiteral(prop.name)) || Object.hasOwn(out, prop.name.text)) {
        return { bad: prop }
      }
      const read = valueOf(ts, prop.initializer)
      if (read.bad) {
        return read
      }
      out[prop.name.text] = read.value
    }
    return { value: out }
  }
  return { bad: node }
}

// The record as `cella migrate` reads it.
export function recordOf(j) {
  const [month, day] = String(j?.fiscal_year ?? '01-01').split('-').map(Number)
  const record = {
    country: j?.country ?? null,
    subdivision: j?.subdivision ?? null,
    locality: j?.locality ?? null,
    currency: j?.currency ?? null,
    fiscal_month: month,
    fiscal_day: day,
    rounding: j?.rounding ?? 'half-away-from-zero',
  }
  return `${JSON.stringify(record, null, 2)}\n`
}

// The feats the build carries, as `cella migrate` reads them: those
// `app.toml` names, in the order of their names.
export function builtOf(feats) {
  return `${JSON.stringify([...feats].sort(), null, 2)}\n`
}
