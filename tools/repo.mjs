// repo: the one reading of the repository every check takes. It lists the
// files git keeps, tracked or not but never ignored, once a run, so a
// folder holding only what an install or a build leaves behind is never
// read; a tree that is no work tree's root, as a tool's test builds or the
// pruned tree, is read from the disk whole but for those leftovers. From that list it builds the tree of
// nodes, an app by its `app.toml` and a feat by its `feat.toml`, each
// manifest read by smol-toml, and it holds the one helper that unwraps a
// TypeScript expression. No check walks the disk or reads a manifest on
// its own (enforcement.md, "How the checks read the tree").

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { parse } from 'smol-toml'

// What a tree outside git holds beside its source, never read: what an
// install or a build leaves, git's own folder and what the dev cluster and
// pgrx keep. In a work tree git ignores each of them already, so no check
// names one to pass over.
const UNREAD = new Set(['node_modules', 'target', 'build', 'dist', '.svelte-kit', '.astro', '.turbo', '.git', '.data', '.pgrx'])

// A path from the root of `repo`, given from it or whole, '' for the root.
const rel = (repo, path = '') => relative(resolve(repo), resolve(repo, path))

// Each work tree's reading, by its absolute path: its files, the folders
// holding them, each folder's names and its manifests, read once a run,
// since no check writes the tree it reads. Any other tree is read again
// each time it is asked, as a tool's test writes it between two checks,
// but while a check holds it (`hold`), which reads it once for that check.
const readings = new Map()
const held = new Set()
const reading = (repo) => {
  const key = resolve(repo)
  if (readings.has(key)) {
    return readings.get(key)
  }
  const { files: all, kept } = listed(key)
  const folders = new Set([''])
  const names = new Map([['', new Set()]])
  for (const file of all) {
    let child = file
    for (let d = dirname(file); ; d = dirname(d)) {
      const at = d === '.' ? '' : d
      if (!names.has(at)) {
        names.set(at, new Set())
      }
      names.get(at).add(basename(child))
      if (at === '' || folders.has(at)) {
        folders.add(at)
        break
      }
      folders.add(at)
      child = at
    }
  }
  const read = { files: all, set: new Set(all), folders, names, manifests: new Map(), tree: null, kept }
  if (kept || held.has(key)) {
    readings.set(key, read)
  }
  return read
}

// Whether `repo` is a work tree's root, read once a run.
export const kept = (repo) => reading(repo).kept

// Read the tree at `repo` once for as long as `run` takes, a work tree's
// or any other, as a check that writes nothing reads it, then let it go.
export async function hold(repo, run) {
  const key = resolve(repo)
  if (held.has(key)) {
    return run()
  }
  held.add(key)
  try {
    return await run()
  } finally {
    held.delete(key)
    if (!readings.get(key)?.kept) {
      readings.delete(key)
    }
  }
}

// The files git keeps at `repo`, tracked or not, never ignored nor deleted
// from the disk, where `repo` is a work tree's root, `kept` for the run;
// any other tree, as a tool's test builds or the pruned tree under the
// ignored `.data/`, every file on the disk but the unread. Sorted, each by
// its path from `repo`.
function listed(repo) {
  try {
    if (!existsSync(join(repo, '.git'))) {
      throw new Error('no work tree')
    }
    const git = (...args) =>
      execFileSync('git', ['ls-files', '-z', ...args], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
        .split('\0')
        .filter(Boolean)
    const gone = new Set(git('--deleted'))
    return { files: [...new Set(git('--cached', '--others', '--exclude-standard'))].filter((f) => !gone.has(f)).sort(), kept: true }
  } catch {
    const out = []
    const walk = (dir) => {
      for (const e of readdirSync(join(repo, dir), { withFileTypes: true })) {
        const path = dir ? join(dir, e.name) : e.name
        if (e.isDirectory()) {
          if (!UNREAD.has(e.name)) {
            walk(path)
          }
        } else if (e.isFile() || e.isSymbolicLink()) {
          out.push(path)
        }
      }
    }
    if (existsSync(repo)) {
      walk('')
    }
    return { files: out.sort(), kept: false }
  }
}

// Every file under `dir`, a path from `repo`, the whole repository where
// none is given, each by its path from `repo`.
export function files(repo, dir = '') {
  const at = rel(repo, dir)
  const all = reading(repo).files
  return at ? all.filter((f) => f.startsWith(`${at}/`)) : all
}

// The files under `dir` none of whose folders below it is named in `skip`,
// as a walk passing over `node_modules/` or `_tests/` reads them.
export const under = (repo, dir, skip = []) => {
  const at = rel(repo, dir)
  const off = new Set(skip)
  return files(repo, at).filter((f) => !f.slice(at ? at.length + 1 : 0).split('/').slice(0, -1).some((d) => off.has(d)))
}

// Whether `path`, from `repo`, is a file the repository holds.
export const isFile = (repo, path) => reading(repo).set.has(rel(repo, path))
// Whether `path`, from `repo`, is a folder holding a file at any depth.
export const isFolder = (repo, path) => reading(repo).folders.has(rel(repo, path))
// The names directly in the folder `dir`, files and folders alike, sorted.
export const entries = (repo, dir = '') => [...(reading(repo).names.get(rel(repo, dir)) ?? [])].sort()
// The folders directly in `dir`, by name, sorted.
export const folders = (repo, dir = '') => entries(repo, dir).filter((n) => isFolder(repo, join(rel(repo, dir), n)))
// The files directly in `dir`, by name, sorted, those `ext` ends where it
// is given.
export const named = (repo, dir = '', ext = '') => entries(repo, dir).filter((n) => !isFolder(repo, join(rel(repo, dir), n)) && n.endsWith(ext))

// A TOML file of the repository as smol-toml reads it, a list over several
// lines as any other: `{}` where the repository lacks it, and where it is
// no TOML, `{}`, its flaw kept for `flaws`.
// Each manifest smol-toml could not read, by its repository and path.
const unread = new Map()
export function toml(repo, path) {
  const r = reading(repo)
  const file = rel(repo, path)
  if (!r.manifests.has(file)) {
    let value = {}
    if (r.set.has(file)) {
      try {
        value = parse(readFileSync(join(repo, file), 'utf8'))
      } catch (e) {
        unread.set(`${resolve(repo)}\0${file}`, `${file}: smol-toml cannot read it: ${e.message.split('\n')[0]}`)
      }
    }
    r.manifests.set(file, value)
  }
  return r.manifests.get(file)
}
// Each manifest read so far that is no TOML, by its path and why.
export const flaws = (repo) => [...unread].filter(([k]) => k.startsWith(`${resolve(repo)}\0`)).map(([, why]) => why)

// A node's manifest file: an app's, apps/<app>, is its app.toml, any
// other's its feat.toml (architecture/tree.md, "The tree").
export const manifestOf = (dir) => join(dir, dirname(dir) === 'apps' ? 'app.toml' : 'feat.toml')
// A node's manifest, as `toml` reads it.
export const manifest = (repo, dir) => toml(repo, manifestOf(rel(repo, dir)))
// Whether `dir` is a node: an app holding its app.toml, or a folder
// holding its feat.toml.
export const isNode = (repo, dir) => isFile(repo, manifestOf(rel(repo, dir)))
// A list a feat's manifest names by its key, `grafts = ["a-b"]` or
// `requires = [ … ]` over several lines; a name of it no string is
// dropped.
export const list = (repo, dir, key) => {
  const v = manifest(repo, dir)[key]
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
}
// A string a feat's manifest names by its key, `category = "finance"`,
// or '' where it names none.
export const word = (repo, dir, key) => {
  const v = manifest(repo, dir)[key]
  return typeof v === 'string' ? v : ''
}

// The tree of nodes: each app, apps/<app> holding its app.toml, and each
// feat below it, nodes nesting as <parent>/feats/<child>. Each node's
// `parent` and `children` are paths from `repo`.
export function tree(repo) {
  const r = reading(repo)
  if (!r.tree) {
    const nodes = new Map()
    const add = (dir, parent) => {
      const children = folders(repo, join(dir, 'feats')).map((c) => join(dir, 'feats', c)).filter((c) => isNode(repo, c))
      nodes.set(dir, { dir, parent, children, app: parent ? nodes.get(parent).app : dir })
      for (const c of children) {
        add(c, dir)
      }
    }
    const apps = folders(repo, 'apps').map((a) => join('apps', a)).filter((a) => isNode(repo, a))
    for (const app of apps) {
      add(app, null)
    }
    r.tree = { apps, nodes }
  }
  return r.tree
}
// The node above a node, or null for an app or a folder no node holds.
export const parentOf = (repo, node) => tree(repo).nodes.get(rel(repo, node))?.parent ?? null
// The nodes above a node, nearest first.
export const ancestors = (repo, node) => {
  const out = []
  for (let n = parentOf(repo, node); n; n = parentOf(repo, n)) {
    out.push(n)
  }
  return out
}
// The nodes directly below a node.
export const childrenOf = (repo, node) => tree(repo).nodes.get(rel(repo, node))?.children ?? []
// Every node below a node, at any depth, each before its own.
export const descendants = (repo, node) => childrenOf(repo, node).flatMap((c) => [c, ...descendants(repo, c)])

// A TypeScript expression bare of what only types it or groups it, `as`,
// `satisfies`, `<T>`, a non-null `!` and parentheses, at any depth.
export const bare = (ts, n) =>
  n && (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n)) ? bare(ts, n.expression) : n
