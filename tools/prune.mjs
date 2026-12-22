// prune: copies the org app with every slice above core removed, the tree
// `cella check pruned` builds and `cella test pruned` serves, to prove
// every feat outside core can be removed (architecture.md, "Removing a
// feat"). Into a fresh directory it copies what the org app is built
// from, the root's manifests, `apps/org`, the brand and the tools, but
// leaves out:
//
//   apps/org/feats/, apps/org/grafts/   every feat and graft of the app,
//   apps/org/plugins/                   and every plugin,
//   apps/org/core/registry/             with the barrels generated for them
//   apps/org/core/shells/web/_e2e/                   the scenarios across them
//   apps/org/core/shells/web/src/lib/server/feats/   the shell's composition root above
//   apps/org/core/shells/web/src/lib/feats/          core, each emptied to a list of none
//
// It drops every workspace dependency on a package it left out from each
// manifest it copies, and refuses a package it keeps that still imports
// one, by a bare specifier in any of its source files: a core package or
// the shell that names a slice above core cannot stand without it. Core's
// SQL that reaches past core fails the pruned tree's migration, and a
// registration or a required effect only a feat makes, its sign-in.
//
// With `--keep <feat>` it keeps that one feat, `apps/org/feats/<feat>`,
// and still leaves out every other feat, every graft and every plugin, so the tree is
// core and that feat alone: a feat that imports another feat or a graft
// is refused, and `cella check pruned` type-checks each feat on its own
// (architecture.md, "Removing a feat").
//
// With `--keep <joint>`, a graft or a plugin, a folder of `apps/org/grafts`
// or `apps/org/plugins` holding a file git does not ignore, it keeps the joint, the
// feats it joins, named by its name, and every graft and plugin joining
// some of them, as an install of exactly those feats carries them, with
// the barrels of `@cella/plugin` its plugins need; every other feat,
// graft and plugin it leaves out, so a joint that imports a feat it does
// not join is refused, and `cella check pruned` type-checks each joint
// with exactly its feats installed (architecture.md, "II. Grafting").
//
// Whatever it keeps, it installs as a coop would: the tree's `app.toml`
// names only the feats and grafts it kept, in the order the app's names
// them, and the shell's composition root above core mounts what the
// registry installs and nothing of its own, since the root's own joins
// feats a kept tree may lack. `cella registry` then writes the
// registry from that `app.toml`, and `cella test pruned` builds the
// tree, migrates it and signs in to it, once a joint.
//
// node tools/prune.mjs <repo> <into> [--keep <feat>|<joint>]

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const at = args.indexOf('--keep')
const keep = at < 0 ? null : args.splice(at, 2)[1]
const [repo, into] = args
if (!repo || !into || (at >= 0 && !keep)) {
  console.error('usage: node tools/prune.mjs <repo> <into> [--keep <feat>|<joint>]')
  process.exit(2)
}

// What the org app is built from, and what of it is above core.
const KEPT = ['apps/org', 'packages/brand', 'tools']
const PRUNED = ['apps/org/feats', 'apps/org/grafts', 'apps/org/plugins', 'apps/org/core/registry', 'apps/org/core/shells/web/_e2e', 'apps/org/core/shells/web/src/lib/server/feats', 'apps/org/core/shells/web/src/lib/feats']
// What no build reads: installs, builds and the dev cluster's data.
const SKIPPED = new Set(['node_modules', 'target', '.data', '.git', '.svelte-kit', 'build', 'dist'])
const SOURCE = /\.(ts|mts|js|mjs|svelte)$/

// The composition root's halves above core, emptied.
const EMPTIED = {
  'apps/org/core/shells/web/src/lib/server/feats/index.ts': [
    "import type { Plugin, Slice } from '@cella/org-db'",
    '',
    '// Pruned: no slice or plugin above core (tools/prune.mjs).',
    'export const root: Slice | undefined = undefined',
    'export const feats: Slice[] = []',
    'export const along: string[] = []',
    'export const plugins: Plugin[] = []',
    '',
  ],
  'apps/org/core/shells/web/src/lib/feats/index.ts': [
    "import type { App, Tie } from '@cella/org-ui'",
    '',
    '// Pruned: no slice or plugin above core (tools/prune.mjs).',
    'export const feats: App[] = []',
    'export const plugins: Tie[] = []',
    '',
  ],
}

// The composition root's halves above core, under `--keep`: what the
// registry installs from the tree's `app.toml`, and no root of its own.
const COMPOSED = {
  'apps/org/core/shells/web/src/lib/server/feats/index.ts': [
    "import type { Slice } from '@cella/org-db'",
    "import { installed } from './registry.ts'",
    '',
    '// Pruned to what the registry installs, and no root (tools/prune.mjs).',
    'export const root: Slice | undefined = undefined',
    'export const feats: Slice[] = [...installed]',
    "export { along, plugins } from './registry.ts'",
    '',
  ],
  'apps/org/core/shells/web/src/lib/feats/index.ts': [
    "import type { App } from '@cella/org-ui'",
    "import { installed } from './registry.ts'",
    '',
    '// Pruned to what the registry installs, and no root (tools/prune.mjs).',
    'export const feats: App[] = [...installed]',
    "export { plugins } from './registry.ts'",
    '',
  ],
}

const isDir = (p) => existsSync(p) && statSync(p).isDirectory()

// The folders of `dir` holding a file git does not ignore, tracked or not
// yet added: a folder a removed joint left holding only ignored files, its
// `node_modules`, is none, as git leaves one behind in a checkout that
// held it built.
function joints(dir) {
  const ls = spawnSync('git', ['-C', repo, 'ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', dir], { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (ls.status !== 0) {
    console.error(`prune: git ls-files ${dir} failed: ${(ls.stderr || String(ls.error)).trim()}`)
    process.exit(2)
  }
  const inside = ls.stdout.split('\0').filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1))
  return [...new Set(inside.filter((f) => f.includes('/')).map((f) => f.split('/')[0]))].sort()
}

// What `--keep` keeps of what the pruned tree leaves out: a feat; or a
// joint, the feats it joins, and the grafts and plugins joining some of
// them, with the barrels of those plugins.
function keeping(name) {
  if (!name) {
    return []
  }
  if (existsSync(join(repo, 'apps/org/feats', name, 'feat.toml'))) {
    return [`apps/org/feats/${name}`]
  }
  const joint = ['apps/org/grafts', 'apps/org/plugins'].filter((d) => joints(d).includes(name)).map((d) => `${d}/${name}`)[0]
  if (!joint) {
    console.error(`prune: no feat, graft or plugin ${name} in apps/org`)
    process.exit(2)
  }
  const feats = name.split('-')
  const missing = feats.filter((f) => !existsSync(join(repo, 'apps/org/feats', f, 'feat.toml')))
  if (missing.length) {
    console.error(`prune: ${joint} joins ${missing.join(', ')}, no feat of apps/org/feats`)
    process.exit(2)
  }
  const within = (d) => joints(d).filter((j) => j.split('-').every((f) => feats.includes(f)))
  const among = within('apps/org/grafts').map((g) => `apps/org/grafts/${g}`)
  const plugins = within('apps/org/plugins')
  const barrels = plugins.length ? ['apps/org/core/registry/ts/package.json', ...plugins.map((p) => `apps/org/core/registry/ts/src/${p}`)] : []
  return [...new Set([...feats.map((f) => `apps/org/feats/${f}`), ...among, ...plugins.map((p) => `apps/org/plugins/${p}`), joint, ...barrels])]
}

// The app's `app.toml` with only what was kept in its lists of feats and
// grafts, each name on a line of its own as the app writes them.
function installs(text, kept) {
  let list = null
  return text
    .split('\n')
    .filter((line) => {
      const open = line.match(/^(feats|grafts)\s*=\s*\[\s*$/)
      if (open) {
        list = open[1]
        return true
      }
      if (list && /^\s*\]/.test(line)) {
        list = null
        return true
      }
      const name = list && line.match(/^\s*"([\w-]+)",?\s*$/)
      return !name || kept.includes(`apps/org/${list}/${name[1]}`)
    })
    .join('\n')
}

const kept = keeping(keep)
const pruned = (rel) => !kept.some((k) => rel === k || rel.startsWith(`${k}/`)) && PRUNED.some((p) => rel === p || rel.startsWith(`${p}/`))

function walk(dir, out, keep) {
  for (const name of readdirSync(dir).sort()) {
    if (SKIPPED.has(name)) {
      continue
    }
    const path = join(dir, name)
    if (isDir(path)) {
      walk(path, out, keep)
    } else if (keep(path)) {
      out.push(path)
    }
  }
  return out
}

// Every package's manifest under `root`, by the package's name.
function packages(root) {
  const found = new Map()
  for (const top of ['apps', 'packages']) {
    if (isDir(join(root, top))) {
      for (const file of walk(join(root, top), [], (p) => p.endsWith('/package.json'))) {
        found.set(JSON.parse(readFileSync(file, 'utf8')).name, dirname(file))
      }
    }
  }
  return found
}

rmSync(into, { recursive: true, force: true })
mkdirSync(into, { recursive: true })
const top = readdirSync(repo).filter((n) => !isDir(join(repo, n)) && !n.startsWith('.'))
const files = [
  ...top.map((n) => join(repo, n)),
  ...KEPT.filter((k) => isDir(join(repo, k))).flatMap((k) => walk(join(repo, k), [], (p) => !pruned(relative(repo, p)))),
]
for (const file of files) {
  const to = join(into, relative(repo, file))
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(file, to)
}
for (const [rel, lines] of Object.entries(keep ? COMPOSED : EMPTIED)) {
  if (isDir(join(repo, dirname(rel)))) {
    mkdirSync(join(into, dirname(rel)), { recursive: true })
    writeFileSync(join(into, rel), lines.join('\n'))
  }
}

if (keep && existsSync(join(repo, 'apps/org/app.toml'))) {
  writeFileSync(join(into, 'apps/org/app.toml'), installs(readFileSync(join(repo, 'apps/org/app.toml'), 'utf8'), kept))
}

const before = packages(repo)
const after = packages(into)
const gone = new Set([...before.keys()].filter((n) => !after.has(n)))

const errors = []
for (const [name, dir] of after) {
  const file = join(dir, 'package.json')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
    for (const dep of Object.keys(manifest[field] ?? {})) {
      if (gone.has(dep)) {
        delete manifest[field][dep]
      }
    }
  }
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`)
  for (const source of walk(dir, [], (p) => SOURCE.test(p))) {
    const text = readFileSync(source, 'utf8')
    for (const m of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](@[\w.-]+\/[\w.-]+)[^'"]*['"]/g)) {
      if (gone.has(m[1])) {
        errors.push(`${relative(into, source)} imports ${m[1]}, a slice above core: ${name} must stand without it`)
      }
    }
  }
}

if (errors.length) {
  for (const e of [...new Set(errors)]) {
    console.error(e)
  }
  console.error(`${errors.length} import(s) of a pruned slice; core and the shell stand without every slice above core`)
  process.exit(1)
}
console.log(`pruned ${gone.size} packages, kept ${after.size}${keep ? `, ${keep} among them` : ''}`)
