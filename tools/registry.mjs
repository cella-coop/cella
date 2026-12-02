// cella registry: writes the shell's registry from a coop's `app.toml`,
// or with --check makes it in memory and fails where a file differs. The
// registry is the composition root's generated half above core: the
// client's `apps/org/core/shells/web/src/lib/feats/registry.ts`, every
// installed slice's app, and the server's `lib/server/feats/registry.ts`, every
// installed slice's slice, each list in the order `app.toml` names them;
// a slice's contract may also export parts of it as namespaces (`export
// * as seats from './seats.ts'`), each a slice or an app of its own,
// written right after it, and its api may export its slice as a function
// of the shell's analytics port, which the registry calls with it. Before
// it writes, it refuses an `app.toml` that names a feat or a graft the
// tree does not hold, or one twice, leaves out a feat its `feat.toml`
// marks `builtin`, names a graft without every feat it joins, or leaves
// out a graft whose feats it installs every one of
// (_corpus/doc/architecture.md, "IV. Composition").
//
//   node tools/registry.mjs [--check] [--app <app.toml>] [<repo>]

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CLIENT = 'apps/org/core/shells/web/src/lib/feats/registry.ts'
export const SERVER = 'apps/org/core/shells/web/src/lib/server/feats/registry.ts'
const RESERVED = new Set(['import', 'export', 'default', 'function', 'class', 'const', 'let', 'new', 'delete', 'in', 'for', 'if', 'do', 'case', 'switch', 'return', 'with', 'void', 'var', 'this', 'try', 'catch'])

// The three keys an `app.toml` has: the coop's name and two lists of
// strings, each over any number of lines.
export function parse(text) {
  const bare = text.replace(/#.*$/gm, '')
  const list = (key) => {
    const m = bare.match(new RegExp(`^${key}\\s*=\\s*\\[([^\\]]*)\\]`, 'm'))
    return m ? [...m[1].matchAll(/"([^"]*)"/g)].map((s) => s[1]) : []
  }
  return { coop: bare.match(/^coop\s*=\s*"([^"]*)"/m)?.[1] ?? '', feats: list('feats'), grafts: list('grafts') }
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

// A slice's package, where it has one: its name and its two layers.
function pkg(dir) {
  const file = join(dir, 'package.json')
  if (!existsSync(file)) {
    return null
  }
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  const layer = (key, own) => (manifest.exports?.[key] ? contract(join(dir, manifest.exports[key]), own) : null)
  return { name: manifest.name, api: layer('./api', 'slice'), app: layer('./app', 'app') }
}

const dirs = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [])

// The org app's feats and grafts above core, as the tree holds them.
export function read(repo) {
  const root = join(repo, 'apps/org')
  const feats = new Map()
  for (const name of dirs(join(root, 'feats'))) {
    const toml = join(root, 'feats', name, 'feat.toml')
    if (existsSync(toml)) {
      const builtin = /^builtin\s*=\s*true\s*$/m.test(readFileSync(toml, 'utf8'))
      feats.set(name, { builtin, pkg: pkg(join(root, 'feats', name, 'core/ts')) ?? pkg(join(root, 'feats', name, 'ts')) })
    }
  }
  const grafts = new Map(dirs(join(root, 'grafts')).map((name) => [name, { pkg: pkg(join(root, 'grafts', name, 'ts')) }]))
  return { feats, grafts }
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
  const file = (layer, own, type, from_) => {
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
    return [
      `// Generated by \`cella registry\` from ${from}, ${app.coop}'s build: never`,
      '// edit it by hand (_corpus/doc/architecture.md, "IV. Composition").',
      `import type { ${type} } from '${from_}'`,
      ...(port ? ["import { port } from '../analytics.ts'"] : []),
      ...imports,
      '',
      `export const installed: ${type}[] = [`,
      ...entries.map((e) => `  ${e},`),
      ']',
      '',
    ].join('\n')
  }
  return { errors, client: file('app', 'app', 'App', '@cella/org-ui'), server: file('api', 'slice', 'Slice', '@cella/org-db') }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const at = args.indexOf('--app')
  const rest = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1))
  const repo = rest[0] ?? process.cwd()
  const path = at >= 0 ? args[at + 1] : join(repo, 'apps/org/app.toml')
  if (!path || !existsSync(path)) {
    console.error(`registry: no app.toml at ${path ?? '(none given)'}`)
    process.exit(1)
  }
  const shown = relative(repo, path).startsWith('..') ? path : relative(repo, path)
  const made = registry(read(repo), parse(readFileSync(path, 'utf8')), shown)
  if (made.errors.length) {
    for (const e of made.errors) {
      console.error(`registry: ${e}`)
    }
    console.error(`registry: ${made.errors.length} refusal(s); the shell is built from what app.toml installs`)
    process.exit(1)
  }
  const files = [
    [CLIENT, made.client],
    [SERVER, made.server],
  ]
  if (check) {
    const stale = files.filter(([rel, text]) => !existsSync(join(repo, rel)) || readFileSync(join(repo, rel), 'utf8') !== text)
    for (const [rel] of stale) {
      console.error(`registry: ${rel} is not what ${shown} makes: run \`cella registry\``)
    }
    if (stale.length) {
      process.exit(1)
    }
    console.log(`registry: ${shown} makes the registry the shell holds`)
  } else {
    for (const [rel, text] of files) {
      writeFileSync(join(repo, rel), text)
    }
    console.log(`registry: wrote ${files.map(([rel]) => rel).join(' and ')} from ${shown}`)
  }
}
