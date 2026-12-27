// The feat check's model of a tree: every package placed on it, the edges
// between them as pnpm's and cargo's manifests name them, and the helpers
// its rules share, built once a run from what tools/repo.mjs reads. Each
// rule of the feat check is a function of this model to its refusals
// (tools/feat-check/index.mjs); none walks the tree on its own.

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { home, laidOut, layerOf } from '../layers.mjs'
import { coreTypes, socketed } from '../fields.mjs'
import { socketed as attachable } from '../attachments.mjs'
import { PG, slices } from '../slices.mjs'
import { ancestors as ancestorsIn, childrenOf as childrenIn, descendants as descendantsIn, files, folders, isFile, isNode as isNodeIn, list, named as namedIn, parentOf as parentIn, tree, word } from '../repo.mjs'

// The categories a feat may name, by who in the coop uses it.
export const categories = ['governance', 'business', 'operations', 'people', 'finance', 'office']

// A package in a node's core outside its own folders, as a library left
// at `core/<lib>/<lang>`: a core holds only these.
const CORE = ['feats', 'grafts', 'libs', 'notary', 'registry', 'shells']

// The paths a manifest's value names, through its conditions.
export const leaves = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [])

// The model of the tree at `repo`; `sql` says whether the rules reading
// SQL and the compiler run, which needs the npm install.
export function model(repo, { sql = true } = {}) {
  // Each file's text, read once a run, by its path from `repo`.
  const texts = new Map()
  const text = (file) => {
    if (!texts.has(file)) {
      texts.set(file, readFileSync(join(repo, file), 'utf8'))
    }
    return texts.get(file)
  }

  // A node: an app, apps/<app> with its manifest, an app.toml, and nothing
  // else there, or a feat, a directory below it with a feat.toml
  // (architecture/tree.md, "The tree"), each read through tools/repo.mjs.
  const isNode = (dir) => isNodeIn(repo, dir)
  // A list a feat.toml names, by its key: `grafts = ["a-b"]`.
  const listed = (dir, key) => list(repo, dir, key)
  const grafted = (dir) => listed(dir, 'grafts')
  // The feats a feat must be installed with, checked at install and never
  // an import: `requires = ["account"]`.
  const required = (dir) => listed(dir, 'requires')
  // The category a feat.toml names: `category = "finance"`.
  const category = (dir) => word(repo, dir, 'category')

  // The node above a node: nodes nest as <parent>/feats/<child>.
  const parentOf = (node) => parentIn(repo, node)
  const ancestors = (node) => ancestorsIn(repo, node)
  const childrenOf = (node) => childrenIn(repo, node)
  const descendants = (node) => descendantsIn(repo, node)
  // The slices of a node's feats/, grafts/ or plugins/, by name.
  const slicesIn = (dir) => slices(dir, repo)
  // A slice's SQL, its pg driver's files read in order, each file's text.
  const sqlIn = (dir) => namedIn(repo, join(dir, PG), '.sql').map((f) => text(join(dir, PG, f)))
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
  const stray = (dir) => {
    const up = dirname(dir)
    return basename(dirname(up)) === 'core' && isNode(dirname(dirname(up))) && !CORE.includes(basename(up))
  }

  // A core feat: a package in its core's feats/. The notary, the layer
  // under every slice, is a core library and no feat.
  const coreFeat = (p) => p.kind === 'core' && Boolean(p.feat)
  // A node's core feats, by name.
  const coreFeats = (node) => slicesIn(join(node, 'core', 'feats'))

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
  // contracts (architecture/plugins.md, "How a plugin acts").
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

  // Every package directory: rs/ or ts/ under apps/, a slice's own folder,
  // and each shell in a core's shells/. The tree is read as tools/repo.mjs
  // reads it: a folder holding only what git ignores, as a move leaves its
  // old path's node_modules/ and build output behind, is no package.
  const walk = (dir, out = []) => {
    for (const name of folders(repo, dir)) {
      const path = join(dir, name)
      if (name === 'rs' || name === 'ts' || (basename(dir) === 'shells' && basename(dirname(dir)) === 'core') || (isFile(repo, join(path, 'package.json')) && atFolder(path))) {
        out.push(path)
      }
      walk(path, out)
    }
    return out
  }
  const dirs = walk('apps')
  // The packages outside the tree, one to a directory of packages/.
  const shared = folders(repo, 'packages').map((n) => join('packages', n)).filter((d) => isFile(repo, join(d, 'package.json')))
  // The site and the docs shell: an app with its package.json at its root and
  // no app.toml, which depends on what it wears of the packages outside the
  // tree alone, the site on the brand and the diagrams, any other on the
  // brand, and on which none may.
  const sites = folders(repo, 'apps').map((a) => join('apps', a)).filter((d) => !isNode(d) && isFile(repo, join(d, 'package.json')))
  const site = (dir) => (dir === 'apps/docs' ? 'the docs shell' : 'the site')
  const wears = (dir) => (dir === 'apps/site' ? ['packages/brand', 'packages/diagrams'] : ['packages/brand'])

  // A package's manifest, its package.json, read once a run.
  const manifests = new Map()
  const manifest = (dir) => {
    if (!manifests.has(dir)) {
      manifests.set(dir, JSON.parse(text(join(dir, 'package.json'))))
    }
    return manifests.get(dir)
  }

  // Edges from each ecosystem's manifests, and each dependency no package
  // of the workspace holds.
  const edges = []
  const unresolved = []
  const byName = new Map()
  for (const dir of [...dirs.filter((d) => isFile(repo, join(d, 'package.json'))), ...shared, ...sites]) {
    byName.set(manifest(dir).name, dir)
  }
  // The workspace package each package's dependencies name, by the name it
  // imports them as: a dependency's key, or the package its alias names,
  // `"m": "workspace:@cella/org-motion@*"`.
  const aliases = new Map()
  for (const dir of byName.values()) {
    const pkg = manifest(dir)
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }
    aliases.set(dir, new Map())
    for (const [key, spec] of Object.entries(deps)) {
      if (String(spec).startsWith('workspace:')) {
        const name = String(spec).match(/^workspace:((?:@[^/@]+\/)?[^/@]+)@/)?.[1] ?? key
        aliases.get(dir).set(key, name)
        byName.has(name) ? edges.push([dir, byName.get(name)]) : unresolved.push(`${dir}: depends on ${name}, which is not in the workspace`)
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

  // The nodes holding a package, and the apps.
  const nodes = [...new Set(dirs.map(place).filter((p) => p && p.node).map((p) => p.node))]
  const apps = tree(repo).apps

  // A package's code: its TypeScript, JavaScript and Svelte files.
  const sources = (dir) => files(repo, dir).filter((f) => /\.(ts|mts|js|mjs|svelte)$/.test(f))
  // The packages on the tree: every one but those outside it.
  const onTree = [...byName.values()].filter((d) => !shared.includes(d) && !sites.includes(d))

  // A slice: a graft, a core feat or graft, or a feat's own package.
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

  // A slice's `models/commands.ts`, where its commands are declared.
  const declaring = (dir) => join(dir, home(join(repo, dir), 'models'), 'commands.ts')
  const acts = (dir) => existsSync(join(repo, declaring(dir)))
  const appCore = (p) => p?.kind === 'core' && !parentOf(p.node)

  // Every feat's and graft's package, core's and an app's, is laid out
  // whatever it holds: a `src/` in it is refused, and each of its files but
  // its `_tests/` sits in a layer.
  const sliced = (p) =>
    p?.kind === 'core' ? Boolean(p.feat || p.graft) || (!p.lib && basename(dirname(p.node)) === 'feats') : p?.kind === 'graft'
  const laid = (dir) => sliced(place(dir)) || laidOut(join(repo, dir))

  // Core's field types, as core field's models list them, none in a tree
  // without core field.
  const fieldModels = 'apps/org/core/feats/field/shared/models/field.ts'
  const fieldTypes = isFile(repo, fieldModels) ? coreTypes(text(fieldModels)) : []
  // The field sockets and attachments sockets a file of a package's models
  // declares (tools/fields.mjs, tools/attachments.mjs), each with what is
  // wrong in them, read once a run.
  const declared = new Map()
  const socketsIn = (file) => {
    if (!declared.has(file)) {
      declared.set(file, { fielded: socketed(file, text(file), fieldTypes), attached: attachable(file, text(file)) })
    }
    return declared.get(file)
  }
  // Each feat's attachments sockets and field sockets, by its name, as its
  // models declare them, held against its SQL's plugs once it is read.
  const sockets = () => {
    const attached = new Map()
    const fielded = new Map()
    for (const dir of byName.values()) {
      const p = place(dir)
      const owner = p?.name ?? p?.lib ?? basename(p?.node ?? dir)
      for (const file of sources(dir)) {
        if (layerOf(laid(dir), relative(join(repo, dir), join(repo, file))) !== 'models') {
          continue
        }
        const { fielded: f, attached: a } = socketsIn(file)
        if (f.sockets.length) {
          fielded.set(owner, [...(fielded.get(owner) ?? []), ...f.sockets])
        }
        if (a.sockets.length) {
          attached.set(owner, [...(attached.get(owner) ?? []), ...a.sockets])
        }
      }
    }
    return { attached, fielded }
  }

  return {
    repo, sql, text,
    isNode, listed, grafted, required, category,
    parentOf, ancestors, childrenOf, descendants, slicesIn, sqlIn, named, below, appOf, feat,
    place, misplaced, stray, coreFeat, coreFeats, describe, barrels, allowed,
    dirs, shared, sites, site, wears, manifest, edges, unresolved, byName, aliases, nodes, apps,
    sources, onTree, slice, mapped, reach, declaring, acts, appCore, sliced, laid, socketsIn, sockets,
  }
}
