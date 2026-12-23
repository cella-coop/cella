// feat check: places every package on the feat tree by its path and refuses
// any dependency the tree does not allow. It reads the manifests cargo and
// pnpm already read, never a list kept by hand.
//
// A node's core holds its libraries, one package each
// (core/libs/<lib>/rs|ts), or is one package itself (core/rs|ts); its
// feats, core/feats/<feat>/ts; the grafts joining them,
// core/grafts/<graft>/ts; the notary, core/notary; the plugin barrels,
// core/registry; and its shells, core/shells/<shell>, which are its root.
// A package anywhere else in it is refused. It is what its feats inherit.
//
//   a package in      may depend on
//   a core library    its own core's libraries; its ancestors' cores; never
//                     a feat, nor a core graft
//   a core feat       its own core's libraries, the notary among them; its
//                     ancestors' cores; never another core feat, nor a core
//                     graft
//   a core graft      its own core's libraries, the core feats it joins
//                     and its ancestors' cores
//   a feat            its own packages and its app's core: core's libraries,
//                     feats and grafts; never another feat, a feat it requires
//                     least of all: a requirement is checked at install
//   a graft           the cores of the feats it joins and of their
//                     ancestors; the grafts that join a proper subset of
//                     its feats, found by name wherever they sit (the
//                     graft order)
//   a plugin          its app's core, its barrels among it, and no feat
//                     nor graft; it imports only its own two barrels, its
//                     app's core and its own files; only a node's root
//                     depends on it
//   the barrels       an app's core/registry, generated: the cores of its
//                     app's feats and its own core; only its app's plugins
//                     depend on it
//   a node's root     its own core and ancestors' cores, the cores and
//                     roots of the feats below it, the grafts and plugins
//                     at or below it; a shell, the other shells of its
//                     node
//
// The packages in packages/ stand outside the tree. The brand depends on
// no package of the repository, and any package may depend on it; the
// diagrams depend on the brand alone, and only the site depends on them.
// The site, apps/site, stands outside it too: it depends on the brand and
// the diagrams alone, and no package depends on it. The docs shell,
// apps/docs, stands outside it as the site does, and depends on the brand
// alone.
//
// Every feat sits flat in its app's feats/, never in another feat's, so a
// feat imports only core. A graft sits at the lowest node whose feats hold
// every feat it joins, the app's, and never joins a feat with one nested in
// it. Nor does it join a core feat, the circles
// or the people, which every slice reads already. A feat's name is unique in its app, since it
// names its schema and the grafts that join it.
//
// It also checks that grafts are named and declared, that a package's
// relative imports stay inside it and point inward through its layers, its
// exports are its public surface, each export's target in the layer it
// names, that nothing re-exports another package of the tree, that only a
// node's root, a shell, imports a slice's app,
// through names.mjs that a feat's TypeScript names no other feat by its op
// or its schema, through floats.mjs that no slice reads an amount, a rate
// or a quantity through a JavaScript float, through currency.mjs that a
// command's request holding an amount its fold writes holds its currency,
// through ui-check.mjs the client layers' rules, through tabs.mjs that a
// record's page shows at most four tabs, its owner's, through specs.mjs
// that a slice declares its views by core's specs and builds no App's
// collections by hand, through faces.mjs that other slices reach a feat
// only through its public models, sockets, plugs and view handles, that a
// feat's or graft's
// commands are named for it and declared only in its models/commands.ts,
// through sql-check.mjs every sql/ file's boundaries,
// through writes.mjs that no feat, graft or core library writes a table it
// does not own, that only the notary writes cella.* and only @cella/org-db
// calls its write functions,
// with no exceptions, and through
// powers.mjs that the power each action's label names is the one its SQL
// registers, that a mandate a fixture adopts grants it, that an
// action with no power declares a check its SQL backs, that every
// action folds, and that a feat keeping a body or threads keeps them
// whole.
// Through states.mjs, that each status a slice's models/status.ts
// declares lists the values its column's CHECK does.
// Through guards.mjs, that a slice registering a guard holds a
// conformance test, its guards from rules but those listed sqlOnly, or is
// pending.
// Through reasons.mjs, that no reason the SQL or a refusal builds shows
// a person: it names the role and the values that are not people's.
// Through calls.mjs, that every slice's calls take and return arrays but
// those it lists pending, each command declaring atomic.
// Through forms.mjs, that every action a slice mounts declares its form's
// fields, and every form read names one, every slice's.
// Through events.mjs, that every domain event carries a version, and each
// version's shape stays as apps/org/events.json records it.
// `--no-sql` skips the SQL, which needs the npm install; the flake's check
// runs with it, on the install the built app holds.

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { amounted, checkSql, placed, schemaName, undeclared, unowned, unpriced, uncarried, unread, definers, executes, joined, links, bindings, unshared } from './sql-check.mjs'
import { agree, covered, declared, embodied, granted, mandates, unfolded, unfollowed, whole } from './powers.mjs'
import { checkUi, mutable } from './ui-check.mjs'
import { checkTabs } from './tabs.mjs'
import { checkMints, checkSpecs } from './specs.mjs'
import { checkFaces } from './faces.mjs'
import { refuse, scanTs } from './writes.mjs'
import { agreeStates, lifecycles } from './states.mjs'
import { marked, unruled } from './guards.mjs'
import { personal } from './reasons.mjs'
import { home, homes, laidOut, layerOf, layers, roots } from './layers.mjs'
import { builderOnly } from './rules.mjs'
import { coreTypes, plugged as fielded, socketed } from './fields.mjs'
import { plugged, socketed as attachable } from './attachments.mjs'
import { linksOnly, opsOf } from './linking.mjs'
import { naming } from './names.mjs'
import { floats, moneyNames, shownMoney } from './floats.mjs'
import { requests, uncurrenced } from './currency.mjs'
import { PG, slices as slicesIn } from './slices.mjs'
import { check as plural } from './calls.mjs'
import { check as formsDeclared } from './forms.mjs'
import { check as versioned } from './events.mjs'

const args = process.argv.slice(2)
const sql = !args.includes('--no-sql')
const repo = args.find((a) => !a.startsWith('--')) ?? process.cwd()
const errors = []
const fail = (msg) => errors.push(msg)

// A node: an app, apps/<app> with its manifest, an app.toml, and nothing
// else there, or a feat, a directory below it with a feat.toml
// (architecture.md, "The tree").
const isNode = (dir) => existsSync(join(repo, dir, dirname(dir) === 'apps' ? 'app.toml' : 'feat.toml'))
// A list a feat.toml names, by its key: `grafts = ["a-b"]`.
const listed = (dir, key) => {
  const text = readFileSync(join(repo, dir, 'feat.toml'), 'utf8')
  const m = text.match(new RegExp(`^${key}\\s*=\\s*\\[([^\\]]*)\\]`, 'm'))
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : []
}
const grafted = (dir) => listed(dir, 'grafts')
// The feats a feat must be installed with, checked at install and never
// an import: `requires = ["account"]`.
const required = (dir) => listed(dir, 'requires')
// The categories a feat may name, by who in the coop uses it.
const categories = ['governance', 'business', 'operations', 'people', 'finance', 'office']
// The category a feat.toml names: `category = "finance"`.
const category = (dir) => readFileSync(join(repo, dir, 'feat.toml'), 'utf8').match(/^category\s*=\s*"([^"]*)"/m)?.[1] ?? ''

// The node above a node: nodes nest as <parent>/feats/<child>.
const parentOf = (node) => {
  const up = dirname(dirname(node))
  return basename(dirname(node)) === 'feats' && isNode(up) ? up : null
}
const ancestors = (node) => {
  const out = []
  for (let n = parentOf(node); n; n = parentOf(n)) {
    out.push(n)
  }
  return out
}
const childrenOf = (node) => {
  const dir = join(repo, node, 'feats')
  return existsSync(dir) ? readdirSync(dir).map((c) => join(node, 'feats', c)).filter(isNode) : []
}
const descendants = (node) => childrenOf(node).flatMap((c) => [c, ...descendants(c)])
// The feat below a node a graft's name part names, at any depth.
const named = (node, part) => descendants(node).find((d) => basename(d) === part)
const below = (node, under) => node === under || ancestors(node).includes(under)
// The app a node is in: the top of its lineage.
const appOf = (node) => [node, ...ancestors(node)].at(-1)
// A feat's package: one on a node below its app, a feat's core or root.
const feat = (p) => Boolean(p.node) && ancestors(p.node).length > 0 && (p.kind === 'core' || p.kind === 'root')

// Where a package sits on the tree, from the directory holding its
// manifest. A slice's folders are its layers: a feat, a graft, a core feat
// and a core graft each hold their package at their own folder.
const place = (dir) => {
  const up = dirname(dir)
  // A feat, its package at its own folder: a leaf feat's core is all of it.
  if (isNode(dir) && parentOf(dir)) {
    return { kind: 'core', node: dir }
  }
  // A shell, `core/shells/<shell>`: the node's root.
  if (basename(up) === 'shells' && basename(dirname(up)) === 'core' && isNode(dirname(dirname(up)))) {
    return { kind: 'root', node: dirname(dirname(up)), shell: basename(dir) }
  }
  // A core feat, at its own folder, `core/feats/<feat>`.
  if (basename(up) === 'feats' && basename(dirname(up)) === 'core' && isNode(dirname(dirname(up)))) {
    return { kind: 'core', node: dirname(dirname(up)), lib: basename(dir), feat: true }
  }
  // A core library, `core/libs/<lib>/<lang>`.
  if (basename(dirname(up)) === 'libs' && basename(dirname(dirname(up))) === 'core' && isNode(dirname(dirname(dirname(up))))) {
    return { kind: 'core', node: dirname(dirname(dirname(up))), lib: basename(up) }
  }
  // An app's own core package, `core/<lang>`.
  if (basename(up) === 'core' && isNode(dirname(up)) && !parentOf(dirname(up))) {
    return { kind: 'core', node: dirname(up) }
  }
  // The notary, `core/notary/<lang>`, and the barrels, `core/registry/<lang>`.
  if (basename(dirname(up)) === 'core' && isNode(dirname(dirname(up))) && ['notary', 'registry'].includes(basename(up))) {
    return { kind: 'core', node: dirname(dirname(up)), lib: basename(up) }
  }
  // A core graft, at its own folder, `core/grafts/<graft>`: core, joining
  // core's feats.
  if (basename(up) === 'grafts' && basename(dirname(up)) === 'core' && isNode(dirname(dirname(up)))) {
    return { kind: 'core', node: dirname(dirname(up)), graft: basename(dir) }
  }
  // A graft, at its own folder, `grafts/<graft>`.
  if (basename(up) === 'grafts' && isNode(dirname(up))) {
    return { kind: 'graft', node: dirname(up), name: basename(dir) }
  }
  // A plugin, `plugins/<owner>-<host>/<lang>`: a tie that holds no memory.
  if (basename(dirname(up)) === 'plugins' && isNode(dirname(dirname(up)))) {
    return { kind: 'plugin', node: dirname(dirname(up)), name: basename(up) }
  }
  if (isNode(up) && !parentOf(up)) {
    return { kind: 'root', node: up }
  }
  return null
}

// A package a slice holds anywhere but at its own folder, as one left at
// a feat's `core/<lang>` or `<lang>`, or a graft's, a core feat's or a
// core graft's `<lang>`: the folder it belongs at, or null.
const misplaced = (dir) => {
  const up = dirname(dir)
  if (basename(up) === 'core' && isNode(dirname(up)) && parentOf(dirname(up))) {
    return dirname(up)
  }
  if (isNode(up) && parentOf(up)) {
    return up
  }
  const at = basename(dirname(up))
  return (at === 'grafts' && isNode(dirname(dirname(up)))) || (['feats', 'grafts'].includes(at) && basename(dirname(dirname(up))) === 'core' && isNode(dirname(dirname(dirname(up)))))
    ? up
    : null
}
// A slice at its own folder: a feat's, a graft's, a core feat's or a core
// graft's package.
const atFolder = (dir) => {
  const p = place(dir)
  return Boolean(p) && ((p.kind === 'core' && (p.feat || p.graft || p.node === dir)) || (p.kind === 'graft' && dirname(dirname(dir)) === p.node))
}

// A package in a node's core outside its own folders, as a library left
// at `core/<lib>/<lang>`: a core holds only these.
const CORE = ['feats', 'grafts', 'libs', 'notary', 'registry', 'shells']
const stray = (dir) => {
  const up = dirname(dir)
  return basename(dirname(up)) === 'core' && isNode(dirname(dirname(up))) && !CORE.includes(basename(up))
}

// A core feat: a package in its core's feats/. The notary, the layer
// under every slice, is a core library and no feat.
const coreFeat = (p) => p.kind === 'core' && Boolean(p.feat)
// A node's core feats, by name.
const coreFeats = (node) => {
  const dir = join(repo, node, 'core', 'feats')
  return slicesIn(dir)
}

const describe = (p, dir) => (p ? `${p.kind} ${p.name ?? p.node ?? ''}`.trim() : 'unplaced') + ` (${dir})`

// A graft of lower order: one joining a proper subset of the feats, found
// by its name wherever it sits in its app, never by the folder holding it.
const lower = (from, to) => {
  const mine = from.name.split('-')
  const theirs = to.name.split('-')
  return theirs.length < mine.length && theirs.every((f) => mine.includes(f))
}

// The plugin barrels, an app's `core/registry/ts`, which `cella registry`
// generates per build: each plugin's two, from its owner's and host's
// contracts (architecture.md, "How a plugin acts").
const barrels = (p) => p?.kind === 'core' && p.lib === 'registry' && !p.feat && ancestors(p.node).length === 0

const allowed = (from, to) => {
  const lineage = [from.node, ...ancestors(from.node)]
  // Only its app's plugins import the barrels, which reach their feats;
  // the barrels reach the cores of their app's feats and its own core.
  if (barrels(to) && !barrels(from)) {
    return from.kind === 'plugin' && appOf(from.node) === to.node
  }
  if (barrels(from)) {
    return to.kind === 'core' && (lineage.includes(to.node) || appOf(to.node) === from.node)
  }
  if (from.kind === 'core') {
    // Core feats sit side by side on core's libraries: none builds on
    // another, nor on a core graft, nor does a core library build on
    // either; a core graft builds on the core feats it joins.
    if (to.kind === 'core' && to.node === from.node && !from.graft && (to.graft || (coreFeat(to) && to.lib !== from.lib))) {
      return false
    }
    if (to.node === from.node && coreFeat(to)) {
      return !from.graft || from.graft.split('-').includes(to.lib)
    }
    return to.kind === 'core' && lineage.includes(to.node)
  }
  if (from.kind === 'graft') {
    const joined = from.name.split('-').map((f) => named(from.node, f)).filter(Boolean)
    const cores = joined.flatMap((j) => [j, ...ancestors(j)])
    return (to.kind === 'core' && (lineage.includes(to.node) || cores.includes(to.node)))
      || (to.kind === 'graft' && appOf(to.node) === appOf(from.node) && lower(from, to))
  }
  if (from.kind === 'plugin') {
    // Its app's core, its barrels among it: never its feats, nor a graft.
    return to.kind === 'core' && lineage.includes(to.node)
  }
  // A root: a shell may depend on another shell of its node, as the cli
  // shell starts the analytics shell.
  const under = descendants(from.node)
  return (to.kind === 'core' && (lineage.includes(to.node) || under.includes(to.node)))
    || (to.kind === 'root' && under.includes(to.node))
    || (to.kind === 'root' && to.node === from.node && Boolean(from.shell) && Boolean(to.shell) && from.shell !== to.shell)
    || ((to.kind === 'graft' || to.kind === 'plugin') && below(to.node, from.node))
}

// The directories under apps/ holding a file git does not ignore, tracked
// or not: one holding only ignored files, as a move leaves its old path's
// node_modules/ and build output behind, is no package. A tree outside git
// is read from the disk whole.
const seen = (() => {
  try {
    const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'apps'], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
    const out = new Set()
    for (const file of files.split('\0').filter(Boolean)) {
      for (let d = dirname(file); d !== '.' && !out.has(d); d = dirname(d)) {
        out.add(d)
      }
    }
    return out
  } catch {
    return null
  }
})()
// Every package directory: rs/ or ts/ under apps/, a slice's own folder,
// and each shell in a core's shells/.
const walk = (dir, out = []) => {
  for (const name of readdirSync(join(repo, dir))) {
    const path = join(dir, name)
    if (['node_modules', 'target', '.git', 'build', '.svelte-kit'].includes(name) || (seen && !seen.has(path)) || !statSync(join(repo, path)).isDirectory()) {
      continue
    }
    if (name === 'rs' || name === 'ts' || (basename(dir) === 'shells' && basename(dirname(dir)) === 'core') || (existsSync(join(repo, path, 'package.json')) && atFolder(path))) {
      out.push(path)
    }
    walk(path, out)
  }
  return out
}
const dirs = existsSync(join(repo, 'apps')) ? walk('apps') : []
// The packages outside the tree, one to a directory of packages/.
const shared = existsSync(join(repo, 'packages'))
  ? readdirSync(join(repo, 'packages')).map((n) => join('packages', n)).filter((d) => existsSync(join(repo, d, 'package.json')))
  : []
// The site and the docs shell: an app with its package.json at its root and
// no app.toml, which depends on what it wears of the packages outside the
// tree alone, the site on the brand and the diagrams, any other on the
// brand, and on which none may.
const sites = existsSync(join(repo, 'apps'))
  ? readdirSync(join(repo, 'apps')).map((a) => join('apps', a)).filter((d) => !isNode(d) && existsSync(join(repo, d, 'package.json')))
  : []
const site = (dir) => (dir === 'apps/docs' ? 'the docs shell' : 'the site')
const wears = (dir) => (dir === 'apps/site' ? ['packages/brand', 'packages/diagrams'] : ['packages/brand'])

// Edges from each ecosystem's manifests.
const edges = []
const byName = new Map()
for (const dir of [...dirs.filter((d) => existsSync(join(repo, d, 'package.json'))), ...shared, ...sites]) {
  byName.set(JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8')).name, dir)
}
// The workspace package each package's dependencies name, by the name it
// imports them as: a dependency's key, or the package its alias names,
// `"m": "workspace:@cella/org-motion@*"`.
const aliases = new Map()
for (const dir of byName.values()) {
  const pkg = JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8'))
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  aliases.set(dir, new Map())
  for (const [key, spec] of Object.entries(deps)) {
    if (String(spec).startsWith('workspace:')) {
      const name = String(spec).match(/^workspace:((?:@[^/@]+\/)?[^/@]+)@/)?.[1] ?? key
      aliases.get(dir).set(key, name)
      byName.has(name) ? edges.push([dir, byName.get(name)]) : fail(`${dir}: depends on ${name}, which is not in the workspace`)
    }
  }
}
if (existsSync(join(repo, 'Cargo.toml'))) {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--no-deps', '--offline', '--format-version', '1'], { cwd: repo, encoding: 'utf8' }))
  for (const p of meta.packages) {
    const dir = relative(repo, dirname(p.manifest_path))
    for (const d of p.dependencies.filter((d) => d.path)) {
      edges.push([dir, relative(repo, d.path)])
    }
  }
}

for (const dir of dirs) {
  if (misplaced(dir)) {
    fail(`${dir}: a slice's folders are its layers; its package sits at ${misplaced(dir)}, its code in ${roots.join('/, ')}/, its _tests/ beside them and its SQL in its pg driver, server/drivers/pg/ (architecture.md, "Laid out")`)
  } else if (stray(dir)) {
    fail(`${dir}: a core library sits in core/libs/; move it to ${join(dirname(dirname(dir)), 'libs', basename(dirname(dir)), basename(dir))}`)
  } else if (!place(dir)) {
    fail(`${dir}: not on the tree; a package sits in a node's core/, core/libs/<lib>/, core/feats/<feat>/, core/grafts/<graft>/, core/notary/, core/registry/ or core/shells/<shell>, a graft, a plugin or a node's root`)
  }
}
for (const [a, b] of edges) {
  if (sites.includes(b)) {
    fail(`${a}: depends on ${b}; no package depends on ${site(b)}`)
    continue
  }
  if (sites.includes(a)) {
    if (!shared.includes(b)) {
      fail(`${a}: depends on ${b}; ${site(a)} depends on no package of the repository but one outside the tree`)
    } else if (b === 'packages/diagrams' && !wears(a).includes(b)) {
      fail(`${a}: depends on ${b}; only the site depends on the diagrams, and ${site(a)} on the brand alone`)
    } else if (!wears(a).includes(b)) {
      fail(`${a}: depends on ${b}; ${site(a)} depends on ${a === 'apps/site' ? 'the brand and the diagrams' : 'the brand'} alone among the packages outside the tree`)
    }
    continue
  }
  if (shared.includes(a)) {
    if (a !== 'packages/diagrams' || b !== 'packages/brand') {
      fail(`${a}: depends on ${b}; a package outside the tree depends on no package of the repository except diagrams on brand`)
    }
    continue
  }
  if (b === 'packages/diagrams') {
    fail(`${a}: depends on ${b}; only the site depends on the diagrams`)
    continue
  }
  if (shared.includes(b)) {
    continue
  }
  const from = place(a)
  const to = place(b)
  if (from && to && !allowed(from, to)) {
    if (feat(from) && to.node !== from.node && to.kind !== 'graft' && feat(to) && required(from.node).includes(basename(to.node))) {
      fail(`${a}: depends on ${b}, of the feat ${basename(to.node)} it requires; a requirement is checked at install, never an import (architecture.md, "Feat flags")`)
      continue
    }
    if (feat(from) && to.node !== from.node && to.kind !== 'graft' && feat(to)) {
      fail(`${a}: depends on ${b}, of the feat ${basename(to.node)}; a feat imports only core: a graft joins feats (architecture.md, "What may depend on what")`)
      continue
    }
    from.kind === 'core' && to.kind === 'core' && to.node === from.node && (coreFeat(to) || to.graft)
      ? fail(`${a}: depends on ${b}, the core ${to.graft ? `graft ${to.graft}` : `feat ${to.lib}`}; ${from.graft ? `core graft ${from.graft} joins no ${to.lib}` : coreFeat(from) ? 'a core feat uses only core\'s libraries and the notary: a core graft joins core feats' : 'a core library imports no feat'} (architecture.md, "Core grafts")`)
      : fail(`${describe(from, a)} may not depend on ${describe(to, b)}`)
  }
}

// Grafts: named by the feats they join, two or more in alphabetical order,
// at the lowest node that holds them all, declared by the feat that
// extends.
const nodes = [...new Set(dirs.map(place).filter((p) => p && p.node).map((p) => p.node))]
for (const node of nodes) {
  const kids = childrenOf(node)
  const gdir = join(repo, node, 'grafts')
  const present = slicesIn(gdir)
  for (const g of present) {
    const parts = g.split('-')
    if (parts.length < 2 || parts.join('-') !== [...new Set(parts)].sort().join('-')) {
      fail(`${node}/grafts/${g}: a graft is named by two or more distinct feats, in alphabetical order`)
    }
    const joined = parts.map((part) => named(node, part))
    // A core feat, the circles or the people, is every slice's to read:
    // no graft joins one.
    const cores = new Set([node, ...ancestors(node)].flatMap((n) => coreFeats(n)))
    parts.filter((part, i) => !joined[i] && cores.has(part)).forEach((part) => fail(`${node}/grafts/${g}: joins ${part}, a core feat, which every feat and graft reads already; no graft joins core (architecture.md, "People are core")`))
    parts.filter((part, i) => !joined[i] && !cores.has(part)).forEach((part) => fail(`${node}/grafts/${g}: joins ${part}, which is not a feat below ${node}`))
    // No graft only links a record to a file: a record's files are its
    // attachments, core blob's (tools/linking.mjs).
    const gpath = join(gdir, g)
    const actionsFile = [join(gpath, 'shared', 'models', 'commands.ts')].find(existsSync)
    const sqlDir = join(gpath, PG)
    const linked = linksOnly({
      name: g,
      ops: actionsFile ? opsOf(readFileSync(actionsFile, 'utf8')) : [],
      sql: existsSync(sqlDir) ? readdirSync(sqlDir).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(join(sqlDir, f), 'utf8')).join('\n') : '',
    })
    if (linked) {
      fail(`${node}/grafts/${linked}`)
    }
    const found = joined.filter(Boolean)
    for (const a of found) {
      for (const b of found.filter((b) => b !== a && below(b, a))) {
        fail(`${node}/grafts/${g}: joins ${basename(a)} and ${basename(b)}, nested in it; a child inherits its parent's core`)
      }
    }
    const lowest = kids.find((k) => found.length === parts.length && found.every((f) => below(f, k)))
    if (lowest) {
      fail(`${node}/grafts/${g}: every feat it joins is below ${lowest}; a graft sits at the lowest node that holds them all`)
    }
    if (!found.some((f) => grafted(f).includes(g))) {
      fail(`${node}/grafts/${g}: no feat it joins declares it in its feat.toml`)
    }
  }
  // Plugins: named by their owner and their host, two feats below the
  // node, at the lowest node that holds both, and never where a graft
  // holds the same tie. No feat declares one.
  const pdir = join(repo, node, 'plugins')
  for (const t of slicesIn(pdir)) {
    const parts = t.split('-')
    if (parts.length !== 2 || parts[0] === parts[1]) {
      fail(`${node}/plugins/${t}: a plugin is named by its owner and its host, two feats, <owner>-<host>`)
      continue
    }
    const tied = parts.map((part) => named(node, part))
    parts.filter((part, i) => !tied[i]).forEach((part) => fail(`${node}/plugins/${t}: ties ${part}, which is not a feat below ${node}`))
    if (tied.every(Boolean)) {
      const [a, b] = tied
      if (below(a, b) || below(b, a)) {
        fail(`${node}/plugins/${t}: ties ${basename(a)} and ${basename(b)}, nested in it; a child inherits its parent's core`)
      }
      const lowest = kids.find((k) => below(a, k) && below(b, k))
      if (lowest) {
        fail(`${node}/plugins/${t}: both feats it ties are below ${lowest}; a plugin sits at the lowest node that holds them, as a graft does`)
      }
    }
    if (present.includes(t)) {
      fail(`${node}/plugins/${t}: the graft ${t} holds this tie; where a plugin would share a graft's name, the graft holds it (architecture.md, "Graft or plugin")`)
    }
  }
  for (const kid of kids) {
    for (const g of grafted(kid).filter((g) => !g.split('-').includes(basename(kid)))) {
      fail(`${kid}: declares ${g}, which does not join it; the feat that extends declares a graft`)
    }
  }
}

// Each app: its manifest is its app.toml alone, a feat's name is unique
// in it, at any depth, and has no hyphen, and every graft a feat declares
// sits at some node of it.
const apps = existsSync(join(repo, 'apps')) ? readdirSync(join(repo, 'apps')).map((a) => join('apps', a)).filter(isNode) : []
for (const app of apps) {
  if (existsSync(join(repo, app, 'feat.toml'))) {
    fail(`${app}/feat.toml: an app's manifest is its app.toml alone; move its name and rung into ${app}/app.toml and remove it (architecture.md, "The tree")`)
  }
  const seen = new Map()
  for (const d of descendants(app)) {
    if (!categories.includes(category(d))) {
      fail(`${d}/feat.toml: names ${category(d) ? `the category ${category(d)}, none of ${categories.join(', ')}` : 'no category'}; each feat names the category a coop finds it in (architecture.md, "Feat flags")`)
    }
    for (const r of required(d)) {
      if (r === basename(d) || !descendants(app).some((x) => basename(x) === r)) {
        fail(`${d}/feat.toml: requires ${r}, which is no other feat of ${app}; a feat requires only its app's other feats`)
      }
    }
  }
  for (const d of descendants(app).filter((d) => parentOf(d) !== app)) {
    fail(`${d}: a feat sits flat in its app's feats/, never in another feat's, ${parentOf(d)}: a feat imports only core (architecture.md, "Feats")`)
  }
  for (const d of descendants(app)) {
    if (basename(d).includes('-')) {
      fail(`${d}: a feat's name has no hyphen; hyphens join feats in a graft's name`)
    }
    seen.has(basename(d))
      ? fail(`${d}: a feat's name is unique in its app, and ${seen.get(basename(d))} holds it already`)
      : seen.set(basename(d), d)
  }
  const held = new Set([app, ...descendants(app)].flatMap((n) => {
    const d = join(repo, n, 'grafts')
    return slicesIn(d)
  }))
  for (const d of descendants(app)) {
    for (const g of grafted(d).filter((g) => !held.has(g))) {
      fail(`${d}: declares graft ${g}, which no node of ${app} holds`)
    }
  }
  // Each e2e scenario's `// covers:` line names slices of the app, its
  // feats and grafts, or `all`, or `core` for the core's alone; and a
  // scenario that drives the shell, importing `./browser.ts` or
  // `./serve.ts` itself or through a helper beside it, has one, or a
  // `// walks:` line, since its imports do not say whose pages it drives
  // (architecture.md, "Tests").
  const e2e = join(app, 'core/shells/web/_e2e')
  const tied = [app, ...descendants(app)].flatMap((n) => {
    const d = join(repo, n, 'plugins')
    return slicesIn(d)
  })
  const slices = new Set([...held, ...tied, ...descendants(app).map((d) => basename(d)), 'all', 'core'])
  const helpers = (file) => [...readFileSync(join(repo, e2e, file), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([^'"]+)['"]/g)].map((m) => m[1])
  const drives = (file, seen = new Set()) => {
    seen.add(file)
    return helpers(file).some((h) => h === 'browser.ts' || h === 'serve.ts' || (!seen.has(h) && existsSync(join(repo, e2e, h)) && drives(h, seen)))
  }
  for (const file of existsSync(join(repo, e2e)) ? readdirSync(join(repo, e2e)).filter((f) => f.endsWith('.test.ts')).sort() : []) {
    const text = readFileSync(join(repo, e2e, file), 'utf8')
    const covers = text.match(/^\/\/ covers: (.*)$/m)
    for (const name of covers ? covers[1].split(/\s+/).filter(Boolean) : []) {
      if (!slices.has(name)) {
        fail(`${e2e}/${file}: covers ${name}, a slice ${app} lacks`)
      }
    }
    // A scenario walking the slices one at a time says what it walks,
    // which reaches each slice its walk takes.
    const walks = text.match(/^\/\/ walks: (.*)$/m)
    if (walks && !['collections', 'slices'].includes(walks[1])) {
      fail(`${e2e}/${file}: walks ${walks[1]}, neither \`collections\` nor \`slices\``)
    }
    if (!covers && !walks && drives(file)) {
      fail(`${e2e}/${file}: drives the shell and has no \`// covers: <slice> …\` line naming the slices whose pages it drives, nor a \`// walks:\` line`)
    }
  }
}

// A package's relative imports stay inside it: no reaching into another
// package's files around its manifest. Inside it, a file in a layer,
// src/<layer>/ or a laid-out package's folder for it (layers.mjs),
// imports only its own layer and the layers inside it, server then
// client, innermost first; a client layer's import of a server one is
// ui-check's to refuse. A file in no layer, or an import of one, is held
// by no layer's rule, but a laid-out package holds none: each of its
// files under client/, server/ or shared/ sits in a layer, and it keeps
// no src/, and its handlers call no query of their own: they reach the
// database through its ports, their SQL in its drivers.
const sources = (dir, out = []) => {
  for (const name of readdirSync(join(repo, dir))) {
    const path = join(dir, name)
    if (['node_modules', 'build', '.svelte-kit', 'dist', '.astro'].includes(name)) {
      continue
    }
    if (statSync(join(repo, path)).isDirectory()) {
      sources(path, out)
    } else if (/\.(ts|mts|js|mjs|svelte)$/.test(name)) {
      out.push(path)
    }
  }
  return out
}
// Change flags (architecture.md, "Flags"): a feat declares each in its
// `feat.toml`, `flags = ["split"]`, a lowercase word or words joined by
// hyphens; only the feat itself reads one, by `flagged(db, '<feat>',
// '<name>')`, `useFlag('<feat>', '<name>')` or `cella.flagged('<feat>',
// '<name>')` in its code or its SQL, outside its `_tests/`; and a flag
// nothing reads is refused, so the commit that makes its change whole
// removes the flag with the branch it chose between.
const flagRead = /\b(?:flagged|useFlag)\(\s*(?:[A-Za-z_$][\w$.]*\s*,\s*)?['"]([^'"]*)['"]\s*,\s*['"]([^'"]*)['"]\s*\)/g
const flagFiles = (dir, out = []) => {
  for (const name of readdirSync(join(repo, dir))) {
    const path = join(dir, name)
    if (['node_modules', 'build', '.svelte-kit', 'dist', '.astro', '_tests'].includes(name)) {
      continue
    }
    if (statSync(join(repo, path)).isDirectory()) {
      flagFiles(path, out)
    } else if (/\.(ts|mts|js|mjs|svelte|sql)$/.test(name)) {
      out.push(path)
    }
  }
  return out
}
for (const app of apps) {
  const feats = new Map(descendants(app).map((d) => [basename(d), d]))
  const read = new Map([...feats.keys()].map((f) => [f, new Set()]))
  for (const file of flagFiles(app)) {
    const lines = readFileSync(join(repo, file), 'utf8').split('\n')
    lines.forEach((text, i) => {
      for (const [, feat, name] of text.matchAll(flagRead)) {
        const own = [...feats.values()].find((d) => file.startsWith(`${d}/`) && !descendants(d).some((c) => file.startsWith(`${c}/`)))
        if (!own || basename(own) !== feat) {
          fail(`${file}:${i + 1}: reads the change flag ${name} of ${feat}; only the feat declaring a flag reads it, never another slice, so read it in ${feats.get(feat) ?? `the feat ${feat}`} (architecture.md, "Flags")`)
        } else if (!listed(own, 'flags').includes(name)) {
          fail(`${file}:${i + 1}: reads the change flag ${name}, which ${own}/feat.toml does not declare; declare it there, flags = ["${name}"] (architecture.md, "Flags")`)
        } else {
          read.get(feat).add(name)
        }
      }
    })
  }
  for (const [feat, d] of feats) {
    for (const name of listed(d, 'flags')) {
      if (!/^[a-z]+(-[a-z]+)*$/.test(name)) {
        fail(`${d}/feat.toml: declares the change flag "${name}"; a flag is a lowercase word, or words joined by hyphens (architecture.md, "Flags")`)
      } else if (!read.get(feat).has(name)) {
        fail(`${d}/feat.toml: declares the change flag ${name}, which nothing of ${feat} reads; once its change is whole, remove the flag with the branch it chose between (architecture.md, "Flags")`)
      }
    }
  }
}

// Core's field types, as core field's models list them, none in a tree
// without core field.
const fieldModels = join(repo, 'apps/org/core/feats/field/shared/models/field.ts')
const fieldTypes = existsSync(fieldModels) ? coreTypes(readFileSync(fieldModels, 'utf8')) : []
// Each feat's attachments sockets and field sockets, by its name, as its
// models declare them (tools/attachments.mjs, tools/fields.mjs), held
// against its SQL's plugs once it is read.
const sockets = new Map()
const fieldSockets = new Map()
// Every feat's and graft's package, core's and an app's, is laid out
// whatever it holds: a `src/` in it is refused, and each of its files but
// its `_tests/` sits in a layer; but a graft `pending` lists (layers.mjs)
// and not yet laid out, read by the shape it holds. The list is the
// checked tree's own, empty where it holds no tools/layers.mjs; a name in
// it whose graft is laid out, holds no `src/` or has no package is
// refused, so the list only shrinks.
const layersFile = join(repo, 'tools/layers.mjs')
const pending = existsSync(layersFile) ? (await import(pathToFileURL(resolve(layersFile)).href)).pending : new Set()
const sliced = (p) =>
  p?.kind === 'core' ? Boolean(p.feat || p.graft) || (!p.lib && basename(dirname(p.node)) === 'feats') : p?.kind === 'graft'
const pended = new Map([...byName.values()].map((dir) => [place(dir), dir]).filter(([p]) => p?.kind === 'graft' && pending.has(p.name)).map(([p, dir]) => [p.name, dir]))
for (const name of pending) {
  const dir = pended.get(name)
  if (!dir) {
    fail(`tools/layers.mjs: ${name} is pending and names no graft's package; take it out of pending, a list that only shrinks`)
  } else if (laidOut(join(repo, dir))) {
    fail(`tools/layers.mjs: ${name} is laid out and still pending; take it out of pending, a list that only shrinks`)
  } else if (!existsSync(join(repo, dir, 'src'))) {
    fail(`tools/layers.mjs: ${name} is pending and holds no src/; take it out of pending, a list that only shrinks`)
  }
}
for (const dir of byName.values()) {
  const p = place(dir)
  const held = sliced(p) && !(p.kind === 'graft' && pending.has(p.name) && !laidOut(join(repo, dir)))
  const laid = held || laidOut(join(repo, dir))
  if (laid && existsSync(join(repo, dir, 'src'))) {
    fail(
      !held
        ? `${dir}/src: a laid-out package holds its code in ${roots.join(', ')}, each file in its layer, and no src/`
        : p.kind === 'core' && (p.feat || p.graft)
          ? `${dir}/src: a core ${p.feat ? 'feat' : 'graft'} is laid out as every feat is, its code in ${roots.join(', ')}, each file in its layer, and no src/`
          : `${dir}/src: every ${p.kind === 'graft' ? 'graft' : 'feat'} is laid out, its code in ${roots.join(', ')}, each file in its layer, and no src/; lay it out as apps/org/feats/expense is (architecture.md, "Laid out")`,
    )
  }
  for (const file of sources(dir)) {
    const text = readFileSync(join(repo, file), 'utf8')
    const at = relative(join(repo, dir), join(repo, file))
    const own = layerOf(laid, at)
    if (laid && !own && (roots.some((r) => at.startsWith(`${r}/`)) || (held && !at.startsWith('_tests/') && !at.startsWith('src/')))) {
      fail(`${file}: sits in no layer; a laid-out package's file sits in its layer's folder, ${layers.map((l) => `${homes[l]}/`).join(', ')}`)
    }
    // A slice's rules use only the builder (tools/rules.mjs).
    if (own === 'models' && basename(at) === 'rules.ts') {
      builderOnly(file, text).forEach((p) => fail(p))
    }
    // A field socket names only core's field types and one of its own
    // feat's powers (tools/fields.mjs); an attachments socket its kind,
    // power and class as words (tools/attachments.mjs).
    if (own === 'models') {
      const p = place(dir)
      const feat = p?.name ?? p?.lib ?? basename(p?.node ?? dir)
      const fielded = socketed(file, text, fieldTypes)
      fielded.problems.forEach((p) => fail(p))
      if (fielded.sockets.length) {
        fieldSockets.set(feat, [...(fieldSockets.get(feat) ?? []), ...fielded.sockets])
      }
      const declared = attachable(file, text)
      declared.problems.forEach((p) => fail(p))
      if (declared.sockets.length) {
        sockets.set(feat, [...(sockets.get(feat) ?? []), ...declared.sockets])
      }
    }
    if (laid && own === 'handlers' && /\.query\s*[<(]/.test(text)) {
      fail(`${file}: a handler calls a query of its own; a laid-out package's handlers reach the database only through its ports, ${homes.interfaces}/, their SQL in its drivers, ${homes.drivers}/ (architecture.md, "Ports and drivers")`)
    }
    for (const [, spec] of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const target = relative(join(repo, dir), resolve(join(repo, dirname(file)), spec))
      const to = layerOf(laid, target)
      if (target.startsWith('..')) {
        fail(`${file}: imports ${spec}, outside its package ${dir}; depend on the package instead`)
      } else if (layers.includes(own) && layers.indexOf(to) > layers.indexOf(own)) {
        fail(`${file}: imports ${spec}, in ${to}, a layer outside its own ${own}; imports point inward, ${layers.join(' → ')}`)
      }
    }
  }
}

// Only plugins and grafts name two feats: a feat's TypeScript, outside
// its _tests/, names no other feat of its app, by its op or by its schema
// in a query it writes (tools/names.mjs).
for (const dir of byName.values()) {
  const p = place(dir)
  if (p?.kind !== 'core' || !feat(p)) {
    continue
  }
  const own = basename(p.node)
  const others = new Set(descendants(appOf(p.node)).map((d) => basename(d)).filter((n) => n !== own))
  for (const file of sources(dir).filter((f) => !relative(dir, f).split('/').includes('_tests'))) {
    for (const { line, feat: other, how } of await naming(file, readFileSync(join(repo, file), 'utf8'), own, others)) {
      fail(`${file}:${line}: names ${other}, another feat, by ${how}; only plugins and grafts name two feats: move what names both into the plugin or graft joining them, ${[own, other].sort().join('-')} (architecture.md, "I. Sealing")`)
    }
  }
}

// No float path: a slice's TypeScript and Svelte, outside its _tests/,
// reads no amount, rate or quantity by parseFloat, Number or a unary plus,
// but through core's money parser, @cella/org-db's money, which is no
// slice and is not read (tools/floats.mjs). Its money is what its SQL, and
// that of the feats it joins, types cella.amount or numeric, and what its
// views and forms show as money.
const sqlIn = (dir) => {
  const pg = join(repo, dir, PG)
  return existsSync(pg) ? readdirSync(pg).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(join(pg, f), 'utf8')).join('\n') : ''
}
for (const dir of byName.values()) {
  const p = place(dir)
  const slice = p && (p.kind === 'graft' || p.kind === 'plugin' || (p.kind === 'core' && (p.feat || p.graft || feat(p))))
  if (!slice) {
    continue
  }
  const name = p.name ?? p.graft ?? (p.feat ? p.lib : basename(p.node))
  const joins = p.kind === 'graft' || p.kind === 'plugin' ? name.split('-').map((part) => named(p.node, part)).filter(Boolean) : p.graft ? name.split('-').map((part) => join(p.node, 'core', 'feats', part)) : []
  const names = moneyNames([dir, ...joins].map(sqlIn).join('\n'))
  const files = sources(dir).filter((f) => !relative(dir, f).split('/').includes('_tests'))
  for (const file of files) {
    shownMoney(readFileSync(join(repo, file), 'utf8'), file).forEach((n) => names.add(n))
  }
  for (const file of files) {
    for (const { line, how, fix } of floats(file, readFileSync(join(repo, file), 'utf8'), names)) {
      fail(`${file}:${line}: reads ${how}, through a JavaScript float; ${fix}, never parseFloat, Number or a unary plus (architecture.md, "Money")`)
    }
  }
}

// The client layers' rules: CSS only in the UI core, state and effects
// only in hooks, no module-level mutable state, no server layer imported
// by a client one, no legacy Svelte or SvelteKit form, and no form on a
// record's page whose write no page predicts, but a slice the checked
// repository's tools/intends.mjs lists pending.
const onTree = [...byName.values()].filter((d) => !shared.includes(d) && !sites.includes(d))
const intendsFile = join(repo, 'tools/intends.mjs')
const unpredicted = existsSync(intendsFile) ? (await import(pathToFileURL(resolve(intendsFile)).href)).pending : new Set()
errors.push(...checkUi(repo, onTree, unpredicted))

// A record's page shows at most four tabs, which the slice owning its
// collection chooses; an extension places its blocks in them and
// declares none of its own.
errors.push(...checkTabs(repo, onTree))

// A slice declares its views by core's specs, whose handles the shell
// mounts by spec; no client app builds an App's collections by hand.
errors.push(...checkSpecs(repo, onTree))

// No handle is minted from another slice's name: a domain event only by
// the plugins' generated registry, a collection only by the feat that
// owns it, once.
errors.push(...checkMints(repo, onTree))

// Other slices reach a feat only through its public face: of its
// bindings, a view handle, a plug or a socket, never its components nor
// its hooks.
errors.push(...checkFaces(repo, onTree))

// A package's exports are its public surface: a library's `.`, a slice's
// `./models`, `./api` (its writes, reads and server slice), `./bindings`
// and `./app` (its client slice), each export's target inside the layer
// its key names, `src/<layer>/` or a laid-out package's folder for it,
// and a library's anywhere inside it.
const surface = new Set(['.', './models', './api', './bindings', './app'])
// The paths a manifest's value names, through its conditions.
const leaves = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [])
const manifest = (dir) => JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8'))
for (const dir of onTree) {
  const pkg = manifest(dir)
  const exports = typeof pkg.exports === 'string' ? { '.': pkg.exports } : (pkg.exports ?? {})
  for (const [key, value] of Object.entries(exports)) {
    // The barrels export each plugin's two, `./<owner>-<host>/client` and
    // `/server`, each at `src/<owner>-<host>/<side>.ts`.
    if (barrels(place(dir))) {
      if (!/^\.\/[a-z]+-[a-z]+\/(client|server)$/.test(key) || leaves(value).some((t) => t !== `./src/${key.slice(2)}.ts`)) {
        fail(`${dir}/package.json: exports ${key}; the barrels export only ./<owner>-<host>/client and /server, each at ./src/<owner>-<host>/<side>.ts, as \`cella registry\` writes them`)
      }
      continue
    }
    if (!surface.has(key)) {
      fail(`${dir}/package.json: exports ${key}; a package exports only ${[...surface].join(', ')}`)
      continue
    }
    const folder = key === '.' ? '' : `${home(join(repo, dir), key.slice(2))}/`
    const laid = laidOut(join(repo, dir))
    for (const target of leaves(value)) {
      const at = relative(join(repo, dir), resolve(join(repo, dir), target))
      if (at.startsWith('..') || !at.startsWith(folder) || (folder && laid && layerOf(laid, at) !== key.slice(2))) {
        fail(`${dir}/package.json: exports ${key} as ${target}, outside ${folder || 'the package'}; an export's target sits in the layer its key names`)
      }
    }
  }
}

// Nothing re-exports around the tree, and only a shell imports a slice's
// app. Each import is resolved to the package it names, through the
// dependency's alias and the package's `imports` (`#lib/*`), a conditional
// entry to every target it names; a module that re-exports a module of
// another package of the tree, by `export … from` or by exporting a name it
// imported, is refused, as is an import of a slice's `./app` by any package
// but a node's root. A library holds no data and is no slice: its subpaths
// are open to what may depend on it.
const slice = (p) => Boolean(p) && (p.kind === 'graft' || (p.kind === 'core' && Boolean(p.graft || coreFeat(p) || (!p.lib && parentOf(p.node)))))
// The targets a `#` specifier maps to, every one its conditions name.
const mapped = (imports, spec) => {
  for (const [key, value] of Object.entries(imports ?? {})) {
    const targets = leaves(value)
    const [head, tail] = key.split('*')
    if (key === spec) {
      return targets
    }
    if (tail !== undefined && targets.length && spec.startsWith(head) && spec.endsWith(tail) && spec.length >= head.length + tail.length) {
      return targets.map((t) => t.replace('*', spec.slice(head.length, spec.length - tail.length)))
    }
  }
  return []
}
// The packages of the tree a bare specifier reaches from `dir`, each with
// its subpath: a dependency's one, or one for each target of a `#` import
// that names a package.
const reach = (dir, pkg, spec) =>
  (spec.startsWith('#') ? mapped(pkg.imports, spec).filter((t) => !t.startsWith('.')) : [spec]).flatMap((s) => {
    const m = s.match(/^((?:@[^/]+\/)?[^/]+)(\/.*)?$/)
    const name = m && (aliases.get(dir).get(m[1]) ?? (m[1] === pkg.name ? pkg.name : null))
    const to = name && byName.get(name)
    return to && onTree.includes(to) ? [{ name, to, sub: `.${m[2] ?? ''}` }] : []
  })
// A slice's contract, what a graft may import of the feats it joins and
// of its smaller grafts: what its package exports, `./models`, `./api` and
// `./bindings`, and a core feat's `.` too, never its app nor a path past
// these; a package declaring no exports, a slice's three.
const contract = (dir) => {
  const exports = manifest(dir).exports ?? { './models': '', './api': '', './bindings': '' }
  const root = coreFeat(place(dir) ?? {})
  return Object.keys(typeof exports === 'string' ? { '.': exports } : exports).filter((k) => k !== './app' && (k !== '.' || root))
}
// The local names an import clause binds: `X`, `{ a, b as c }`, `* as N`.
const bound = (clause) =>
  clause.replace(/[{}]/g, ',').split(',').map((s) => s.trim().replace(/^type\s+/, '').replace(/^\*\s+as\s+/, '').split(/\s+as\s+/).pop()).filter((s) => /^[\w$]+$/.test(s))
for (const dir of onTree) {
  const pkg = manifest(dir)
  const shell = place(dir)?.kind === 'root'
  const grafting = place(dir)?.kind === 'graft' || Boolean(place(dir)?.graft)
  const plugging = place(dir)?.kind === 'plugin'
  for (const [key, value] of Object.entries(pkg.imports ?? {})) {
    for (const target of leaves(value).filter((t) => t.startsWith('.'))) {
      if (relative(join(repo, dir), resolve(join(repo, dir), target)).startsWith('..')) {
        fail(`${dir}/package.json: imports ${key} as ${target}, outside its package; depend on the package instead`)
      }
    }
  }
  for (const file of sources(dir)) {
    const text = readFileSync(join(repo, file), 'utf8')
    const foreign = (spec) => reach(dir, pkg, spec).filter((r) => r.name !== pkg.name)
    for (const [, spec] of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'".][^'"]*)['"]/g)) {
      // A plugin imports only its own two barrels, its app's core and its
      // own files: never its feats, nor any other package.
      if (plugging) {
        // Each target a `#` import maps to, under every condition, is held
        // alone: its own file, or a package it may import.
        const targets = spec.startsWith('#') ? mapped(pkg.imports, spec) : [spec]
        const mine = ['client', 'server'].map((side) => `./${place(dir).name}/${side}`)
        const may = (t) => {
          const rs = reach(dir, { ...pkg, imports: {} }, t)
          return rs.length > 0 && rs.every((r) => r.name === pkg.name || (barrels(place(r.to)) ? mine.includes(r.sub) : place(r.to)?.kind === 'core' && [place(dir).node, ...ancestors(place(dir).node)].includes(place(r.to).node)))
        }
        // A client file reaches no server barrel, however it names it.
        const client = file.endsWith('.svelte') || /\/src\/(app|hooks|components|bindings)\//.test(file)
        if (client && targets.some((t) => !t.startsWith('.') && reach(dir, { ...pkg, imports: {} }, t).some((r) => barrels(place(r.to)) && r.sub === mine[1]))) {
          fail(`${file}: imports ${spec}, its server barrel, from a client layer; a plugin's client side imports only its client barrel`)
        }
        if (!targets.length || !targets.every((t) => t.startsWith('.') || may(t))) {
          const at = [...byName].find(([, d]) => barrels(place(d)) && place(d).node === appOf(place(dir).node))?.[0] ?? '@cella/plugin'
          fail(`${file}: imports ${spec}; a plugin imports only its two generated barrels, ${at}${mine[0].slice(1)} and ${at}${mine[1].slice(1)}, its app's core and its own files (architecture.md, "How a plugin acts")`)
        }
      }
      for (const r of foreign(spec)) {
        if (!shell && slice(place(r.to)) && (r.sub === './app' || r.sub.startsWith('./app/'))) {
          fail(`${file}: imports ${spec}, the app of ${r.name}; only a shell imports a slice's app, so use its contract, what it shares in ./bindings`)
        } else if (grafting && slice(place(r.to)) && !contract(r.to).includes(r.sub)) {
          fail(`${file}: imports ${spec}, past the contract of ${r.name}; a graft imports only the contracts of its feats and of its smaller grafts, here ${contract(r.to).join(', ') || 'none'} (architecture.md, "Graft order")`)
        }
      }
    }
    for (const [, spec] of text.matchAll(/\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g)) {
      // But the barrels, which `cella registry` makes of re-exports alone.
      for (const name of barrels(place(dir)) ? [] : new Set(foreign(spec).map((r) => r.name))) {
        fail(`${file}: re-exports ${spec}, of ${name}; nothing re-exports another package of the tree, so import it from the package that owns it`)
      }
    }
    const imported = new Map()
    for (const [, clause, spec] of text.matchAll(/\bimport\s+(?:type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
      if (foreign(spec).length) {
        bound(clause).forEach((n) => imported.set(n, spec))
      }
    }
    const exported = [
      ...[...text.matchAll(/\bexport\s+(?:type\s+)?\{([^}]*)\}(?!\s*from\b)/g)].flatMap(([, list]) => list.split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0])),
      ...[...text.matchAll(/\bexport\s+default\s+([\w$]+)\s*;?\s*$/gm)].map(([, n]) => n),
    ]
    for (const n of new Set(exported.filter((n) => imported.has(n)))) {
      fail(`${file}: re-exports ${n}, imported from ${imported.get(n)}; nothing re-exports another package of the tree, so import it from the package that owns it`)
    }
  }
}

// Peer-agnostic: a feat's sockets and plugs name only core's types and its
// own. A `socket(feat, name)` in a feat's models is named for the feat, and
// a file of its models declaring one, or of its `./bindings`, where its
// plugs are, imports no package of the tree but its app's core and the
// feat's own: each import resolved by its name, through an alias or a `#`
// import, a dependency declared or not (architecture.md, "Plugins").
const peer = (dir, pkg, spec) =>
  (spec.startsWith('#') ? mapped(pkg.imports, spec).filter((t) => !t.startsWith('.')) : [spec]).flatMap((s) => {
    const m = s.match(/^((?:@[^/]+\/)?[^/]+)(\/.*)?$/)
    const name = m && (aliases.get(dir).get(m[1]) ?? m[1])
    const to = name && byName.get(name)
    if (!to || to === dir || !onTree.includes(to)) {
      return []
    }
    const q = place(to)
    const lineage = [place(dir).node, ...ancestors(place(dir).node)]
    return q && ((q.kind === 'core' && !barrels(q) && lineage.includes(q.node)) || (q.kind !== 'graft' && q.kind !== 'plugin' && q.node === place(dir).node)) ? [] : [name]
  })
for (const dir of onTree) {
  const p = place(dir)
  const own = p?.kind === 'core' && !p.graft ? (coreFeat(p) ? p.lib : !p.lib && parentOf(p.node) ? basename(p.node) : null) : null
  if (!own) {
    continue
  }
  const pkg = manifest(dir)
  const laid = laidOut(join(repo, dir))
  for (const file of sources(dir)) {
    const text = readFileSync(join(repo, file), 'utf8').replace(/\/\/.*$/gm, '')
    const layer = layerOf(laid, relative(join(repo, dir), join(repo, file)))
    const declared = layer === 'models' ? [...text.matchAll(/\bsocket\s*(?:<[\s\S]*?>)?\s*\(\s*['"]([^'"]*)['"]\s*,\s*['"]([^'"]*)['"]/g)] : []
    for (const [, feat, name] of declared.filter(([, f]) => f !== own)) {
      fail(`${file}: declares the socket ${name} under ${feat}'s name; a feat declares its sockets under its own, socket('${own}', '${name}') (architecture.md, "Plugins", Peer-agnostic)`)
    }
    if (!declared.length && layer !== 'bindings') {
      continue
    }
    const what = declared.length ? 'declares a socket' : 'is of its ./bindings, where its plugs are,'
    for (const [, spec] of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'".][^'"]*)['"]/g)) {
      for (const name of new Set(peer(dir, pkg, spec))) {
        fail(`${file}: ${what} and imports ${spec}, of ${name}; a feat's sockets and plugs name only core's types and its own, so type them with core's or ${own}'s and let a plugin or a graft join ${name} (architecture.md, "Plugins", Peer-agnostic)`)
      }
    }
  }
}

// A feat declares a socket only where a joint fills it: each
// `const <name> = socket(…)` in a feat's models is plugged, `plug(<arg>, …)`,
// by a plugin or a graft joining the feat, its argument traced to the
// socket the feat declares. Field and attachments sockets, which core's
// stores fill, are their own checks' (architecture.md, "II. Grafting").
const stripped = (file) => readFileSync(join(repo, file), 'utf8').replace(/\/\/.*$/gm, '')
// What a module takes from another by name, `import { a as b } from` or
// `export { a as b } from`: each local b, its source a and the specifier.
const takes = (src, kind) =>
  new Map(
    [...src.matchAll(new RegExp(`\\b${kind}\\s*(?:type\\s+)?\\{([^}]*)\\}\\s*from\\s*['"]([^'"]+)['"]`, 'g'))].flatMap(([, list, spec]) =>
      list
        .split(',')
        .map((x) => x.trim().replace(/^type\s+/, ''))
        .filter(Boolean)
        .map((x) => {
          const [name, local = name] = x.split(/\s+as\s+/).map((y) => y.trim())
          return [local, { name, spec }]
        }),
    ),
  )
// Where the name `name`, taken from `spec` in `file` of the package `dir`,
// is declared: the module that makes it and the name it makes it under,
// followed through a relative module, a `#` import, the export a package
// names for the subpath imported, and the re-exports on the way, `export {
// … } from` and `export * from`. A package and a name are no proof; only
// the module declaring it is.
const follow = (dir, file, spec, name, seen) => {
  const pkg = manifest(dir)
  for (const t of spec.startsWith('#') ? mapped(pkg.imports, spec) : [spec]) {
    if (t.startsWith('.')) {
      const base = resolve(spec.startsWith('#') ? join(repo, dir) : dirname(join(repo, file)), t)
      const at = [base, `${base}.ts`, `${base}.js`, join(base, 'index.ts'), join(base, 'index.js')].find((f) => existsSync(f) && statSync(f).isFile())
      const found = at && exported(dir, relative(repo, at), name, seen)
      if (found) {
        return found
      }
      continue
    }
    for (const { to, sub } of reach(dir, pkg, t)) {
      const exports = manifest(to).exports
      for (const target of leaves((typeof exports === 'string' ? { '.': exports } : (exports ?? {}))[sub])) {
        const found = exported(to, relative(repo, resolve(join(repo, to), target)), name, seen)
        if (found) {
          return found
        }
      }
    }
  }
  return null
}
// Where a name a module exports is declared: by what it re-exports or
// imports under that name, or the module itself where it makes it.
const exported = (dir, file, name, seen) => {
  if (seen.has(`${file}#${name}`) || !existsSync(join(repo, file))) {
    return null
  }
  seen.add(`${file}#${name}`)
  const src = stripped(file)
  const from = takes(src, 'export').get(name) ?? takes(src, 'import').get(name)
  if (from) {
    return follow(dir, file, from.spec, from.name, seen)
  }
  if (new RegExp(`\\bconst\\s+${name.replace(/\$/g, '\\$')}\\b`).test(src)) {
    return { file, name }
  }
  for (const [, spec] of src.matchAll(/\bexport\s*\*\s*from\s*['"]([^'"]+)['"]/g)) {
    const found = follow(dir, file, spec, name, seen)
    if (found) {
      return found
    }
  }
  return null
}
// The sockets a joint plugs, each `<module>#<name>`: a plug's argument
// counts only as an import traced to the module declaring it, so a local
// the joint makes itself, or another module's of the same name, plugs
// nothing.
const plugsOf = (dir) =>
  sources(dir).flatMap((file) => {
    const src = stripped(file)
    const imports = takes(src, 'import')
    return [...src.matchAll(/\bplug\s*(?:<[\s\S]*?>)?\s*\(\s*([\w$]+)/g)].flatMap(([, local]) => {
      const from = imports.get(local)
      const at = from && follow(dir, file, from.spec, from.name, new Set())
      return at ? [`${at.file}#${at.name}`] : []
    })
  })
const joints = [...byName.values()]
  .filter((d) => onTree.includes(d))
  .map((d) => ({ p: place(d), d }))
  .filter(({ p }) => p && (p.kind === 'plugin' || p.kind === 'graft' || (p.kind === 'core' && p.graft)))
  .map(({ p, d }) => ({ feats: (p.name ?? p.graft).split('-'), plugs: new Set(plugsOf(d)) }))
for (const dir of onTree) {
  const p = place(dir)
  const own = p?.kind === 'core' && !p.graft ? (coreFeat(p) ? p.lib : !p.lib && parentOf(p.node) ? basename(p.node) : null) : null
  if (!own) {
    continue
  }
  const laid = laidOut(join(repo, dir))
  for (const file of sources(dir).filter((f) => layerOf(laid, relative(join(repo, dir), join(repo, f))) === 'models')) {
    const text = readFileSync(join(repo, file), 'utf8').replace(/\/\/.*$/gm, '')
    for (const [, name, sname] of text.matchAll(/\bconst\s+([\w$]+)\s*(?::[^=\n]*)?=\s*socket\s*(?:<[\s\S]*?>)?\s*\(\s*['"][^'"]*['"]\s*,\s*['"]([^'"]*)['"]/g)) {
      if (!joints.some((j) => j.feats.includes(own) && j.plugs.has(`${file}#${name}`))) {
        fail(`${file}: declares the socket ${sname}, ${name}, which no plugin of plugins/ and no graft joining ${own} plugs; a feat adds a socket only when a joint fills it, so remove it, or add the plugin or graft that plugs it, plug(${name}, …) (architecture.md, "II. Grafting")`)
      }
    }
  }
}

// A feat's or graft's commands are declared in its `models/commands.ts` and
// nowhere else: no other file imports a label or the `Commands` type, and
// no `models/ops.ts` is left. Each command is its own,
// `<feat>:<entity>:<verb>`. A library of the app's core that has commands,
// as `circle` does, is held to the same, its commands named for it.
const declaring = (dir) => join(dir, home(join(repo, dir), 'models'), 'commands.ts')
const acts = (dir) => existsSync(join(repo, declaring(dir)))
const appCore = (p) => p?.kind === 'core' && !parentOf(p.node)
const labels = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]@cella\/org-commands['"]/g
const declares = (text) =>
  [...text.matchAll(labels)].some(([, names]) =>
    names.split(',').some((n) => ['confluent', 'bounded', 'ordered', 'Commands'].includes(n.replace(/^\s*type\s+/, '').trim())))
for (const dir of byName.values()) {
  const p = place(dir)
  if (!p || p.kind === 'plugin' || (appCore(p) && !acts(dir))) {
    continue
  }
  const own = declaring(dir)
  for (const file of sources(dir).filter((f) => f !== own)) {
    if (file === join(dir, home(join(repo, dir), 'models'), 'ops.ts')) {
      fail(`${file}: commands are declared in models/commands.ts`)
    } else if (declares(readFileSync(join(repo, file), 'utf8'))) {
      fail(`${file}: declares a command outside ${own}`)
    }
  }
  if (!existsSync(join(repo, own))) {
    continue
  }
  const name = p.kind === 'graft' ? p.name : appCore(p) ? (p.lib ?? p.graft ?? basename(dirname(dir))) : basename(p.node)
  for (const [, action] of readFileSync(join(repo, own), 'utf8').matchAll(/^\s*'([^']+)':/gm)) {
    if (action.split(':').length !== 3 || action.split(':')[0] !== name) {
      fail(`${own}: ${action} is not a command of ${name}, <${name}>:<entity>:<verb>`)
    }
  }
}

// A plugin holds no memory: no commands, no action declared by its
// `models/commands.ts` or by an import of the labels; no handlers, no
// `handlers/` layer; and no state, no `drivers/` layer, no
// `models/status.ts` and no module-level mutable state. Its SQL is
// sql-check's to refuse (architecture.md, "Graft or plugin").
for (const dir of [...byName.values()].filter((d) => place(d)?.kind === 'plugin')) {
  const why = `a plugin holds no SQL, commands, handlers or state; a tie that must remember is a graft (architecture.md, "Graft or plugin")`
  const laid = laidOut(join(repo, dir))
  const models = home(join(repo, dir), 'models')
  for (const file of sources(dir)) {
    const rel = relative(join(repo, dir), join(repo, file))
    const text = readFileSync(join(repo, file), 'utf8')
    if (rel === `${models}/commands.ts` || rel === `${models}/ops.ts` || declares(text)) {
      fail(`${file}: declares a command; ${why}`)
    } else if (layerOf(laid, rel) === 'handlers') {
      fail(`${file}: is a handler; ${why}`)
    } else if (layerOf(laid, rel) === 'drivers' || rel === `${models}/status.ts`) {
      fail(`${file}: keeps state; ${why}`)
    } else if (mutable(file, text)) {
      fail(`${file}: keeps module-level mutable state; ${why}`)
    }
  }
}

// How many actions there are, every one of which folds.
let actionCount = 0
let statusCount = 0

if (sql) {
  const known = new Set(['cella'])
  for (const node of nodes) {
    childrenOf(node).forEach((k) => known.add(basename(k)))
    const gdir = join(repo, node, 'grafts')
    for (const g of slicesIn(gdir)) {
      known.add(schemaName(g))
    }
    // A core feat's schema, which its SQL names: org's circle; and a core
    // graft's: org's circle_policy.
    const cdir = join(repo, node, 'core')
    coreFeats(node).forEach((f) => known.add(f))
    for (const g of slicesIn(join(cdir, 'grafts'))) {
      known.add(schemaName(g))
    }
  }
  const found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [], foreign: [], follows: [] }
  errors.push(...placed(repo, apps), ...await checkSql(repo, apps, known, found), ...undeclared(found), ...unowned(found), ...unpriced(found), ...uncarried(found), ...unread(found), ...definers(found), ...executes(found), ...unshared(found))
  // A command's request holding an amount its op's fold writes holds its
  // currency, read by the TypeScript type its handler takes, as `cella
  // check public` reads one (tools/currency.mjs).
  const amounts = amounted(found)
  if (amounts.size) {
    errors.push(...uncurrenced(amounts, requests(repo)))
  }
  // A graft reads a feat it joins only through its published queries, and
  // a guard through its guard query, with no exception.
  errors.push(...joined(found))
  // A graft's table is a link, a record of its own or a registry, with no
  // exception.
  errors.push(...links(found))
  // A graft's op registers each end it binds, or is declared to bind only
  // a member, with no exception.
  errors.push(...bindings(found))
  // A reason the log keeps names no person (architecture.md, "Guards").
  errors.push(...await personal(repo, apps))
  // What a feat's, a graft's, a core library's or the shell's TypeScript
  // writes outside its own schema, refused with what its SQL does there;
  // what it writes in cella.*, but the notary's; and a call of the
  // notary's write functions, but @cella/org-db's.
  for (const [name, dir] of byName) {
    const p = place(dir)
    const writer = name === '@cella/org-db'
    if (p?.kind === 'graft') {
      found.foreign.push(...await scanTs(repo, dir, p.name, schemaName(p.name)))
    } else if (p?.kind === 'core' && parentOf(p.node)) {
      found.foreign.push(...await scanTs(repo, dir, basename(p.node), basename(p.node)))
    } else if (p?.kind === 'core') {
      const lib = p.lib ?? p.graft ?? basename(p.node)
      found.foreign.push(...await scanTs(repo, dir, lib, schemaName(lib), { notary: lib === 'notary', writer }))
    } else if (p?.kind === 'plugin') {
      // A plugin holds no memory and writes no SQL: every write in its
      // src is refused, as the shell's is.
      found.foreign.push(...await scanTs(repo, dir, p.name, null))
    } else if (p?.kind === 'root') {
      // The shell owns no schema and writes no SQL: every write in its
      // src is refused, of a slice's table or of cella.*.
      found.foreign.push(...await scanTs(repo, dir, name, null))
    }
  }
  errors.push(...refuse(found.foreign))
  // A feat's or graft's ops, and those of a core library that has
  // actions, not the app core's own types.
  const owned = [...byName.values()].filter((d) => {
    const p = place(d)
    return p && !(appCore(p) && !acts(d))
  })
  const ops = await declared(repo, owned)
  errors.push(...agree(ops, found.powers, found.cites, found.stances), ...covered(ops, found))
  // Every action's fold: one with none is refused, as one with no power
  // is (architecture.md, "Folds").
  errors.push(...unfolded(ops, found.folds ?? []))
  // An attachments socket names one of its own feat's powers, and its SQL
  // plugs the same (tools/attachments.mjs).
  for (const feat of new Set([...sockets.keys(), ...(found.plugs ?? []).map((p) => p.owner)])) {
    errors.push(...plugged(feat, sockets.get(feat) ?? [], found.plugs ?? [], found.powers))
  }
  // A field socket names one of its own feat's powers, and its SQL plugs
  // the same (tools/fields.mjs).
  for (const feat of new Set([...fieldSockets.keys(), ...(found.fieldPlugs ?? []).map((p) => p.owner)])) {
    errors.push(...fielded(feat, fieldSockets.get(feat) ?? [], found.fieldPlugs ?? [], found.powers))
  }
  actionCount = ops.length
  // A feat's body or threads kept whole: their commands, powers, folds,
  // the mention table, the reaction guard and the session's mount.
  const feats = [...byName.values()]
    .map((d) => [d, place(d)])
    .filter(([, p]) => p?.kind === 'core' && parentOf(p.node) && !p.lib && !p.graft)
    .map(([d, p]) => {
      const api = join(repo, d, home(join(repo, d), 'api'))
      // A feat mounts one body per kind it keeps one for; several where
      // more than one of its collections does, as account's and
      // returns' do.
      const mounts = existsSync(api)
        ? readdirSync(api).filter((f) => statSync(join(api, f)).isFile()).reduce((n, f) => n + (readFileSync(join(api, f), 'utf8').match(/^\s+body:\s*[{\w]/gm) ?? []).length, 0)
        : 0
      // Its server's TypeScript outside its `_tests/`, whose SQL saves its
      // body through core body's `cella.body_logged`.
      const server = sources(d)
        .filter((f) => /\.(ts|mts)$/.test(f) && relative(d, f).split('/')[0] === 'server' && !f.split('/').includes('_tests'))
        .map((path) => ({ path, text: readFileSync(join(repo, path), 'utf8') }))
      return { name: basename(p.node), dir: d, file: declaring(d), mounts, sources: server }
    })
  errors.push(...whole(feats, ops, found))
  errors.push(...embodied(repo, feats))
  // The mandates each app's fixtures adopt, which every power must be
  // among.
  const { parse } = await import('smol-toml')
  const grants = []
  for (const app of apps) {
    const dir = join(repo, app, 'fixtures')
    for (const name of existsSync(dir) ? readdirSync(dir) : []) {
      const file = join(dir, name, 'motion.toml')
      if (existsSync(file)) {
        grants.push(...mandates(parse(readFileSync(file, 'utf8')).motion, name))
      }
    }
  }
  errors.push(...granted(ops, grants, found.stances))
  // Each op a slice reacts to (`on`) is one a row of `cella.follows` its
  // own SQL registers lets an effect follow.
  const reacting = []
  for (const dir of byName.values()) {
    const p = place(dir)
    const owner = p?.kind === 'graft' ? p.name : p?.kind === 'core' ? basename(p.node) : null
    for (const file of owner ? sources(dir) : []) {
      reacting.push({ file, owner, text: readFileSync(join(repo, file), 'utf8') })
    }
  }
  errors.push(...unfollowed(reacting, found.follows))
  // Each slice's lifecycles, held equal to the CHECK on the column each
  // names, in the slice's own schema.
  const slices = []
  for (const dir of byName.values()) {
    const p = place(dir)
    const schema = p?.kind === 'graft' ? schemaName(p.name) : p?.kind === 'core' && parentOf(p.node) ? basename(p.node) : null
    if (schema) {
      slices.push({ dir, schema })
    }
  }
  const declaredStates = await lifecycles(repo, slices)
  statusCount = declaredStates.length
  errors.push(...agreeStates(declaredStates, found.listed ?? []))
}

// Every guard comes from a rule, but those listed sqlOnly: a slice that
// registers one holds a conformance test, or is pending, and that test
// holds its guards' words, or is unsaid (guards.mjs).
const guarded = unruled(repo)
errors.push(...guarded.errors)
const gapCount = guarded.ruled.reduce((n, s) => n + marked(repo, s.dir).length, 0)

// Every slice's calls take and return arrays but those pending
// (calls.mjs), every slice's forms declare their fields
// (forms.mjs), and every domain event carries a version, frozen once
// written (events.mjs); the compiler they read them by is the npm
// install's, as the SQL's parser is.
let eventCount = 0
let called = { held: 0, pending: 0 }
let formed = { held: 0 }
if (sql) {
  called = await plural(repo)
  errors.push(...called.errors)
  formed = await formsDeclared(repo)
  errors.push(...formed.errors)
  const events = versioned(repo)
  errors.push(...events.errors)
  eventCount = events.count
}

if (errors.length) {
  console.error(errors.map((e) => `feat check: ${e}`).join('\n'))
  process.exit(1)
}
const folded = sql ? `, all ${actionCount} actions fold, all ${statusCount} statuses match their CHECK` : ''
console.log(`feat check: ${dirs.length} packages, ${edges.length} edges, ${nodes.length} nodes, all on the tree, ${shared.length + sites.length} outside it${folded}, ${guarded.ruled.length} slices' guards from rules with ${gapCount} gaps listed, ${guarded.pending.length} pending and ${guarded.unsaid.length} unsaid (node tools/guards.mjs)${sql ? `, ${called.held} slices' calls plural and ${called.pending} pending (tools/calls.mjs), ${formed.held} slices' forms declared (tools/forms.mjs), ${eventCount} domain events versioned` : ''}`)
