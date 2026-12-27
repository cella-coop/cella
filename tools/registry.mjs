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
// install every one of (architecture.md, "How a plugin acts"); the
// server's also those of them along a requirement edge, `along`, whose
// effects run in the transaction of the write they hook. It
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
// default export of literals, or a level outside its country, and one
// installing a feat that keeps jurisdiction data, a file per country,
// with none for the record's country; and the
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
// port, and for an app, `views`, its views by core's specs, which the
// registry mounts with `mounted`, with the collections of others it
// extends and its settings pages where it exports them beside,
// `extensions` and `settings`) and its namespace parts, each holding its
// own of the same name.
export function contract(index, own) {
  const text = readFileSync(index, 'utf8')
  const exported = (t, name) =>
    new RegExp(`export\\s+const\\s+${name}\\b`).test(t) || new RegExp(`export\\s*\\{[^}]*\\b${name}\\b(?!\\s+as)[^}]*\\}`).test(t)
  const mine = (t) => exported(t, own)
  const main = mine(text)
    ? 'const'
    : own === 'slice' && /export\s+function\s+slice\s*\(/.test(text)
      ? 'port'
      : own === 'app' && exported(text, 'views')
        ? 'views'
        : null
  const parts = [...text.matchAll(/export\s+\*\s+as\s+(\w+)\s+from\s+'(\.[^']+)'/g)]
    .filter((m) => existsSync(join(dirname(index), m[2])) && mine(readFileSync(join(dirname(index), m[2]), 'utf8')))
    .map((m) => m[1])
  const beside = main === 'views' ? ['extensions', 'settings'].filter((n) => exported(text, n)) : []
  return main || parts.length ? { main, parts, ...(beside.length ? { beside } : {}) } : null
}

// A plugin's package, where it has one: its name, its tie, its effects
// and the sockets it plugs, read from every source of the package, its
// scripts of every kind and its components' scripts, its tests left out.
function plugin(dir, name) {
  const file = join(dir, 'package.json')
  if (!existsSync(file)) {
    return null
  }
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  const layer = (key, own) => (typeof manifest.exports?.[key] === 'string' ? contract(join(dir, manifest.exports[key]), own)?.main === 'const' : false)
  const sources = files(dir).filter((f) => SOURCE.test(f) && !/\.d\.[cm]?ts$/.test(f) && !/\/_tests\//.test(f.slice(dir.length)))
  const plugs = sources.flatMap((f) => plugsOf(f, `@cella/plugin/${name}/client`))
  return { name: manifest.name, app: layer('./app', 'tie'), api: layer('./api', 'plugin'), plugs }
}

// The sockets a plugin's module plugs, read from its syntax and never
// run, a Svelte component's from each of its scripts: each call of
// core's `plug`, however the module binds it (its own name, an alias,
// `ui.plug` off the kit's namespace, a name a `const` gives either or
// destructures off the namespace), with a type argument or without, and
// each plug it writes by hand, an object with a `socket`. Each is its
// first argument, the socket: its name as the module binds it and, where
// it imports it from its client barrel, by name or off a namespace, the
// name the barrel exports it under, or null where it takes it from
// anywhere else. Any other use of plug or of the kit's namespace, which
// the registry cannot follow (passed, exported, read by a computed key),
// is listed as unread, which the registry refuses.
export function plugsOf(file, barrel) {
  const ts = createRequire(import.meta.url)('typescript')
  return scripts(ts, file).flatMap((sf) => plugsIn(ts, sf, barrel))
}

function plugsIn(ts, sf, barrel) {
  const bare = (n) => (n && (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n)) ? bare(n.expression) : n)
  const named = (n) => (ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : null)
  // The names the module binds to core's plug and ui, and to its barrel's
  // sockets and the barrel itself.
  const plugs = new Set()
  const uis = new Set()
  const bound = new Map()
  const barrels = new Set()
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !st.importClause?.namedBindings || st.importClause.isTypeOnly || !ts.isStringLiteral(st.moduleSpecifier)) {
      continue
    }
    const from = st.moduleSpecifier.text
    const nb = st.importClause.namedBindings
    if (ts.isNamespaceImport(nb)) {
      if (from === '@cella/org-ui') {
        uis.add(nb.name.text)
      } else if (from === barrel) {
        barrels.add(nb.name.text)
      }
      continue
    }
    for (const el of nb.elements.filter((e) => !e.isTypeOnly)) {
      if (from === '@cella/org-ui' && named(el.propertyName ?? el.name) === 'plug') {
        plugs.add(el.name.text)
      } else if (from === barrel) {
        bound.set(el.name.text, named(el.propertyName ?? el.name))
      }
    }
  }
  // A member read off a namespace, `ns.x` or `ns['x']`: the namespace and
  // the name.
  const member = (n) => {
    const e = bare(n)
    const of = e && (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) ? bare(e.expression) : null
    if (!of || !ts.isIdentifier(of)) {
      return null
    }
    const name = ts.isPropertyAccessExpression(e) ? e.name.text : ts.isStringLiteralLike(e.argumentExpression) ? e.argumentExpression.text : null
    return name ? [of.text, name] : null
  }
  const isPlug = (n) => {
    const e = bare(n)
    const m = member(e)
    return Boolean((e && ts.isIdentifier(e) && plugs.has(e.text)) || (m && uis.has(m[0]) && m[1] === 'plug'))
  }
  const socketOf = (n) => {
    const e = bare(n)
    const m = member(e)
    if (e && ts.isIdentifier(e)) {
      return { local: e.text, socket: bound.get(e.text) ?? null }
    }
    return m && barrels.has(m[0]) ? { local: `${m[0]}.${m[1]}`, socket: m[1] } : { local: e ? e.getText(sf) : 'nothing', socket: null }
  }
  const walk = (node, visit) => {
    visit(node)
    ts.forEachChild(node, (c) => walk(c, visit))
  }
  // A name a `const` gives core's plug or the kit's namespace binds it
  // too, as does one destructured off the namespace, `const { plug:
  // attach } = ui`, its rest the namespace still.
  const bind = (set, name) => !set.has(name) && Boolean(set.add(name))
  for (let grew = true; grew; ) {
    grew = false
    walk(sf, (n) => {
      const init = ts.isVariableDeclaration(n) && n.initializer ? bare(n.initializer) : null
      if (init && ts.isIdentifier(n.name)) {
        grew = (isPlug(init) && bind(plugs, n.name.text)) || (ts.isIdentifier(init) && uis.has(init.text) && bind(uis, n.name.text)) || grew
      } else if (init && ts.isObjectBindingPattern(n.name) && ts.isIdentifier(init) && uis.has(init.text)) {
        for (const el of n.name.elements.filter((e) => ts.isIdentifier(e.name))) {
          const key = el.propertyName ? named(el.propertyName) : el.name.text
          grew = (el.dotDotDotToken ? bind(uis, el.name.text) : key === 'plug' && bind(plugs, el.name.text)) || grew
        }
      }
    })
  }
  // Every other reference to plug or the namespace is one the registry
  // cannot follow: a plug-bound name is only called or given a name by a
  // `const` the module keeps; the namespace is only read by a literal
  // member, given a name, or destructured by literal keys into names.
  const out = []
  const outer = (n) => (n.parent && bare(n.parent) !== n.parent && n.parent.expression === n ? outer(n.parent) : n)
  const kept = (decl) => !ts.isVariableStatement(decl.parent.parent) || !decl.parent.parent.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  const called = (n) => {
    const o = outer(n)
    const p = o.parent
    return (ts.isCallExpression(p) && p.expression === o) || (ts.isVariableDeclaration(p) && p.initializer === o && ts.isIdentifier(p.name) && kept(p))
  }
  const read = (n) => {
    const o = outer(n)
    const p = o.parent
    if ((ts.isPropertyAccessExpression(p) || ts.isElementAccessExpression(p)) && p.expression === o) {
      const m = member(p)
      return Boolean(m) && (m[1] !== 'plug' || called(p))
    }
    if (ts.isVariableDeclaration(p) && p.initializer === o && kept(p)) {
      return ts.isIdentifier(p.name) || (ts.isObjectBindingPattern(p.name) && p.name.elements.every((e) => ts.isIdentifier(e.name) && (!e.propertyName || named(e.propertyName) !== null)))
    }
    return false
  }
  const typed = (n) => Boolean(n) && (ts.isTypeNode(n) || typed(n.parent))
  const declares = (n) => {
    const p = n.parent
    return (
      ts.isImportSpecifier(p) || ts.isNamespaceImport(p) || ts.isImportClause(p) || ((ts.isPropertyAccessExpression(p) || ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p)) && p.name === n) || (ts.isBindingElement(p) && (p.name === n || p.propertyName === n))
    )
  }
  walk(sf, (n) => {
    if (!ts.isIdentifier(n) || !(plugs.has(n.text) || uis.has(n.text)) || declares(n) || typed(n)) {
      return
    }
    if (ts.isExportSpecifier(n.parent) || !(plugs.has(n.text) ? called(n) : read(n))) {
      const at = outer(n).parent
      out.push({ unread: at.getText(sf).replace(/\s+/g, ' ').slice(0, 60) })
    }
  })
  walk(sf, (n) => {
    if (ts.isCallExpression(n) && isPlug(n.expression)) {
      out.push(socketOf(n.arguments[0]))
    } else if (ts.isObjectLiteralExpression(n)) {
      for (const p of n.properties) {
        if (ts.isShorthandPropertyAssignment(p) && p.name.text === 'socket') {
          out.push(socketOf(p.name))
        } else if (ts.isPropertyAssignment(p) && named(p.name) === 'socket') {
          out.push(socketOf(p.initializer))
        }
      }
    }
  })
  return out
}

// The embed kinds a feat's app offers on core's one embed socket: each
// page among its exported `views` whose fields declare an `embed`, by
// the name its collection's spec gives it, or each collection of its
// exported `app` whose page declares one, by the collection's name,
// read from its syntax and never run. It follows
// a name to the object it binds, in its module or imported from one
// beside it, and an object's spreads; what it cannot read so (a call, a
// computed key, a name bound outside the package) it lists as unread,
// which the registry refuses rather than pass unmatched.
export function embedsOf(file) {
  const out = { kinds: [], unread: [] }
  if (!file || !existsSync(file)) {
    return out
  }
  const ts = createRequire(import.meta.url)('typescript')
  const parsed = new Map()
  const source = (f) => parsed.get(f) ?? parsed.set(f, scripts(ts, f)[0] ?? ts.createSourceFile(f, '', ts.ScriptTarget.Latest, true)).get(f)
  const bare = (n) => (n && (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n)) ? bare(n.expression) : n)
  const key = (p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) || ts.isNumericLiteral(p.name)) ? p.name.text : null)
  const shown = (at) => (at ? bare(at.node).getText(at.sf).replace(/\s+/g, ' ').slice(0, 60) : 'a method')
  // The expression a module binds a name to, by its own declaration or
  // its import from a module beside it; and the one a module exports
  // under a name, by its declaration, its `export { a as b }` or its
  // re-export from a module beside it.
  const bound = (sf, name, depth) => {
    if (depth > 16) {
      return null
    }
    for (const st of sf.statements) {
      if (ts.isVariableStatement(st)) {
        const d = st.declarationList.declarations.find((x) => ts.isIdentifier(x.name) && x.name.text === name && x.initializer)
        if (d) {
          return { sf, node: d.initializer }
        }
      }
      const nb = ts.isImportDeclaration(st) ? st.importClause?.namedBindings : null
      const el = nb && ts.isNamedImports(nb) ? nb.elements.find((x) => x.name.text === name) : null
      const there = el && beside(sf.fileName, st.moduleSpecifier.text)
      if (el) {
        return there ? exported(source(there), (el.propertyName ?? el.name).text, depth + 1) : null
      }
    }
    return null
  }
  const exported = (sf, name, depth) => {
    for (const st of sf.statements) {
      if (!ts.isExportDeclaration(st) || st.isTypeOnly) {
        continue
      }
      const there = st.moduleSpecifier ? beside(sf.fileName, st.moduleSpecifier.text) : null
      const el = st.exportClause && ts.isNamedExports(st.exportClause) ? st.exportClause.elements.find((x) => x.name.text === name) : null
      if (el) {
        const as = (el.propertyName ?? el.name).text
        return st.moduleSpecifier ? (there ? exported(source(there), as, depth + 1) : null) : bound(sf, as, depth + 1)
      }
      const all = !st.exportClause && there ? exported(source(there), name, depth + 1) : null
      if (all) {
        return all
      }
    }
    return bound(sf, name, depth)
  }
  // The object literal an expression is, following the names it reads.
  const object = (at, depth = 0) => {
    const e = at && bare(at.node)
    if (e && ts.isIdentifier(e)) {
      const b = bound(at.sf, e.text, depth + 1)
      return b ? object(b, depth + 1) : null
    }
    return e && ts.isObjectLiteralExpression(e) ? { sf: at.sf, obj: e } : null
  }
  // An object's members by name, its spreads followed, the last winning.
  const members = (at, what) => {
    const all = new Map()
    for (const p of at.obj.properties) {
      if (ts.isSpreadAssignment(p)) {
        const spread = object({ sf: at.sf, node: p.expression })
        if (spread) {
          members(spread, what).forEach((v, k) => all.set(k, v))
        } else {
          out.unread.push(`${what} spreads ${shown({ sf: at.sf, node: p.expression })}`)
        }
      } else if (ts.isShorthandPropertyAssignment(p)) {
        all.set(p.name.text, { sf: at.sf, node: p.name })
      } else if (key(p) === null) {
        out.unread.push(`${what} names a member by ${p.name ? p.name.getText(at.sf) : 'nothing'}`)
      } else {
        all.set(key(p), ts.isPropertyAssignment(p) ? { sf: at.sf, node: p.initializer } : null)
      }
    }
    return all
  }
  // The call of one of core's specs an expression is, following the
  // names it reads, by its callee's name.
  const spec = (at, depth = 0) => {
    const e = at && bare(at.node)
    if (e && ts.isIdentifier(e)) {
      const b = bound(at.sf, e.text, depth + 1)
      return b ? spec(b, depth + 1) : null
    }
    return e && ts.isCallExpression(e) && ts.isIdentifier(e.expression) && SPECS.has(e.expression.text) ? { sf: at.sf, call: e, name: e.expression.text } : null
  }
  const sf = source(file)
  // A feat's views by core's specs: each page whose fields declare an
  // `embed`, by the name its collection's spec gives it.
  const views = exported(sf, 'views', 0)
  if (views) {
    let list = bare(views.node)
    if (list && ts.isCallExpression(list) && list.expression.getText(views.sf) === 'Object.freeze' && list.arguments.length === 1) {
      list = bare(list.arguments[0])
    }
    if (!list || !ts.isArrayLiteralExpression(list)) {
      out.unread.push(`its views are ${shown(views)}`)
      return out
    }
    for (const el of list.elements) {
      const at = { sf: views.sf, node: ts.isSpreadElement(el) ? el.expression : el }
      const view = !ts.isSpreadElement(el) && spec(at)
      if (!view) {
        out.unread.push(`its view ${shown(at)} is no call of core's specs`)
        continue
      }
      if (view.name !== 'page') {
        continue
      }
      const [of, fields] = view.call.arguments
      const read = fields && object({ sf: view.sf, node: fields })
      if (!read) {
        out.unread.push(`its page ${shown(at)}'s fields are ${fields ? shown({ sf: view.sf, node: fields }) : 'none'}`)
        continue
      }
      if (!members(read, `its page ${shown(at)}`).has('embed')) {
        continue
      }
      const owner = of && spec({ sf: view.sf, node: of })
      const named = owner?.name === 'collection' && owner.call.arguments[0] && bare(owner.call.arguments[0])
      if (named && ts.isStringLiteralLike(named)) {
        out.kinds.push(named.text)
      } else {
        out.unread.push(`its page ${shown(at)}'s collection is ${of ? shown({ sf: view.sf, node: of }) : 'none'}`)
      }
    }
    return out
  }
  const declared = exported(sf, 'app', 0)
  const app = declared && object(declared)
  if (!declared) {
    return out
  }
  if (!app) {
    out.unread.push(`its app is ${shown(declared)}`)
    return out
  }
  const listed = members(app, 'its app').get('collections')
  const collections = listed && object(listed)
  if (listed && !collections) {
    out.unread.push(`its collections are ${shown(listed)}`)
  }
  for (const [name, at] of collections ? members(collections, 'its collections') : []) {
    const collection = object(at)
    const page = collection && members(collection, `its collection ${name}`).get('page')
    const read = page && object(page)
    if (!collection) {
      out.unread.push(`its collection ${name} is ${shown(at)}`)
    } else if (page && !read) {
      out.unread.push(`its collection ${name}'s page is ${shown(page)}`)
    } else if (read && members(read, `its collection ${name}'s page`).has('embed')) {
      out.kinds.push(name)
    }
  }
  return out
}

// A module's source as TypeScript reads it: a script by its extension,
// a Svelte component by each of its `<script>` blocks.
function scripts(ts, file) {
  const text = readFileSync(file, 'utf8')
  if (file.endsWith('.svelte')) {
    return [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => ts.createSourceFile(file, m[1], ts.ScriptTarget.Latest, true, ts.ScriptKind.TS))
  }
  const kind = /\.tsx$/.test(file) ? ts.ScriptKind.TSX : /\.jsx$/.test(file) ? ts.ScriptKind.JSX : /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS
  return [ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)]
}

// The module a relative specifier names from a file, by its path as
// written or with `.ts` or `/index.ts`; null for a package's.
function beside(from, spec) {
  if (!spec.startsWith('.')) {
    return null
  }
  const path = join(dirname(from), spec)
  return [path, `${path}.ts`, join(path, 'index.ts')].find((f) => SOURCE.test(f) && existsSync(f)) ?? null
}

// What a module's source is written in: a script or a Svelte component.
const SOURCE = /\.(svelte|[cm]?[jt]sx?)$/

// Core's four view specs, the calls a feat's views are made by.
const SPECS = new Set(['card', 'collection', 'dashboard', 'page'])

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
  // The embed kinds its app offers on core's embed socket, and what of
  // its app the registry cannot read for them.
  const { kinds: embeds, unread } = typeof manifest.exports?.['./app'] === 'string' ? embedsOf(join(dir, manifest.exports['./app'])) : { kinds: [], unread: [] }
  return { name: manifest.name, api: layer('./api', 'slice'), app: layer('./app', 'app'), bindings: Boolean(manifest.exports?.['./bindings']), sockets: [...new Set(sockets)].sort(), embeds, unread }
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
      const text = readFileSync(toml, 'utf8')
      const builtin = /^builtin\s*=\s*true\s*$/m.test(text)
      const requires = [...(text.match(/^requires\s*=\s*\[([^\]]*)\]/m)?.[1] ?? '').matchAll(/"([^"]*)"/g)].map((r) => r[1])
      feats.set(name, { builtin, requires, pkg: pkg(join(root, 'feats', name)) })
    }
  }
  const grafts = new Map(slices(join(root, 'grafts')).map((name) => [name, { pkg: pkg(join(root, 'grafts', name)) }]))
  const plugins = slices(join(root, 'plugins'))
  const ties = new Map(plugins.map((name) => [name, plugin(join(root, 'plugins', name, 'ts'), name)]))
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
  errors.push(...unmatched(tree, installed))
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
    let views = false
    slices.forEach((s, i) => {
      const c = s.pkg?.[layer]
      if (!c) {
        return
      }
      const a = alias(names[i])
      const beside = { extensions: c.beside?.includes('extensions'), settings: c.beside?.includes('settings') }
      const specs = [...(c.main === 'views' ? [`views as ${a}`, ...Object.keys(beside).filter((n) => beside[n]).map((n) => `${n} as ${a}${capital(n)}`)] : c.main ? [`${own} as ${a}`] : []), ...c.parts.map((p) => `${p} as ${a}${capital(p)}`)]
      imports.push(`import { ${specs.join(', ')} } from '${s.pkg.name}/${layer}'`)
      if (c.main === 'port') {
        port = true
        entries.push(`${a}(port)`)
      } else if (c.main === 'views') {
        views = true
        const args = [a, beside.extensions ? `${a}Extensions` : beside.settings ? 'undefined' : null, beside.settings ? `${a}Settings` : null].filter(Boolean)
        entries.push(`mounted('${names[i]}', ${args.join(', ')})`)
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
      ...(views ? [`import { mounted } from '${from_}'`] : []),
      ...imports,
      '',
      `export const installed: ${type}[] = [`,
      ...entries.map((e) => `  ${e},`),
      ']',
      '',
      ...(layer === 'api'
        ? [
            '// The plugins along a requirement edge, whose owner its host requires or',
            '// which requires its host: their effects run in the transaction of the',
            '// write they hook (_corpus/doc/architecture.md, "When a plugin acts").',
            `export const along: readonly string[] = Object.freeze([${edged(tree, ties).map((n) => `'${n}'`).join(', ')}])`,
            '',
          ]
        : []),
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

// The plugins among `names` along a requirement edge: each whose owner its
// host's `feat.toml` requires, or which requires its host, so the two are
// always installed together.
export function edged(tree, names) {
  const requires = (feat) => tree.feats.get(feat)?.requires ?? []
  return names.filter((name) => {
    const [owner, host] = name.split('-')
    return requires(host).includes(owner) || requires(owner).includes(host)
  })
}

// The `cella.follows` rows `cella migrate` registers for the plugins
// along a requirement edge among `names`: for each, every one of its
// owner's public ops, of `ops`, as `apps/org/public.json` lists them,
// may follow every one of its host's, owned by the plugin. A carried call
// runs only an owner's write whose op is public (`carry` in
// `@cella/org-db`), so every call it lets run has its row here.
export function follows(tree, names, ops) {
  const of = (feat) => ops.filter((op) => op.split(':')[0] === feat)
  return edged(tree, names).flatMap((plugin) => {
    const [owner, host] = plugin.split('-')
    return of(host).flatMap((cause) => of(owner).map((op) => ({ cause, op, plugin })))
  })
}

// The plugs a build would leave unmatched, each naming what would fix it:
// a plugin's plug whose socket its host's models do not export, as its
// client barrel exports them, one it takes from anywhere but the barrel
// among them, and a use of plug it cannot follow; a socket one plugin
// plugs twice; an installed feat's app
// whose embeds the registry cannot read; and two installed feats
// offering one embed kind on core's embed socket (architecture.md,
// "IV. Composition").
export function unmatched(tree, installed) {
  const errors = []
  for (const name of built(tree, installed)) {
    const host = name.split('-')[1]
    const sockets = tree.feats.get(host).pkg.sockets
    const seen = new Set()
    for (const { local, socket, unread } of tree.ties?.get(name)?.plugs ?? []) {
      if (unread) {
        errors.push(`the plugin ${name} uses core's plug where the registry cannot follow it, in ${unread}: call plug, or a name a const gives it, in the module that imports it`)
      } else if (socket === null) {
        errors.push(`the plugin ${name} plugs ${local}, which it takes from no socket of its barrel @cella/plugin/${name}/client: plug one of ${host}'s sockets${sockets.length ? ` (${sockets.join(', ')})` : `, of which its models export none`}, or drop the plug`)
      } else if (!sockets.includes(socket)) {
        errors.push(`the plugin ${name} plugs ${socket}, which ${host}'s models do not export as a socket: export the socket from ${host}'s models, or drop the plug`)
      } else if (seen.has(socket)) {
        errors.push(`the plugin ${name} plugs ${host}'s socket ${socket} twice: plug each socket once`)
      }
      seen.add(socket ?? local)
    }
  }
  const kinds = new Map()
  for (const name of installed) {
    for (const what of tree.feats.get(name)?.pkg?.unread ?? []) {
      errors.push(`the feat ${name}'s app offers what the registry cannot read for core's embed socket: ${what}. Declare its views by core's specs, each page's fields an object and its collection named by a string, in its app's modules, so its embeds are matched`)
    }
    for (const kind of tree.feats.get(name)?.pkg?.embeds ?? []) {
      if (kinds.has(kind)) {
        errors.push(`the feats ${kinds.get(kind)} and ${name} both offer the embed kind ${kind} on core's embed socket, each its collection ${kind}'s page's embed: rename one's collection, or drop its embed`)
      } else {
        kinds.set(kind, name)
      }
    }
  }
  return errors
}

// The plugins a coop builds: each of `plugins/`, named by two feats, whose
// owner and host it installs, each with its package.
const built = (tree, installed) => (tree.plugins ?? []).filter((t) => t.split('-').length === 2 && t.split('-').every((f) => installed.has(f) && tree.feats.get(f)?.pkg))

// A public domain event's handle in a plugin's server barrel, by its noun
// and verb: `meeting:item:agree` is `itemAgree`, which the plugin imports
// and hooks, never the op as a string.
export const handle = (op) => op.split(':').slice(1).join('-').replace(/[-_]+(\w)/g, (_, c) => c.toUpperCase())

// The plugin barrels, the package `@cella/plugin` in BARRELS: for each
// plugin whose owner and host the coop installs, `<owner>-<host>/client`,
// the owner's plugs and the host's sockets, and `/server`, the owner's
// api and the host's public domain events, each by its handle; all a plugin imports of its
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
    if (events.length) {
      dependencies['@cella/org-db'] = 'workspace:*'
    }
    out.set(`src/${name}/client.ts`, [
      ...head(`The plugin ${name}'s client side: its owner's plugs and its host's sockets.`),
      ...(owner.bindings ? [`export * from '${owner.name}/bindings'`] : []),
      ...(host.sockets.length ? [`export { ${host.sockets.join(', ')} } from '${host.name}/models'`] : []),
      ...(owner.bindings || host.sockets.length ? [] : ['export {}']),
      '',
    ].join('\n'))
    out.set(`src/${name}/server.ts`, [
      ...head(`The plugin ${name}'s server side: its owner's api and its host's public domain events.`),
      ...(events.length ? [`import { domainEvent } from '@cella/org-db'`] : []),
      ...(owner.api?.main ? [`export { slice as owner } from '${owner.name}/api'`] : []),
      `export const events = {${events.map((e) => ` ${handle(e)}: domainEvent('${e}')`).join(',')}${events.length ? ' ' : ''}} as const`,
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

// The models folder of the slice's package at `dir`, where it has one.
export function modelsAt(dir) {
  const file = join(dir, 'package.json')
  const models = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).exports?.['./models'] : null
  return typeof models === 'string' ? dirname(join(dir, models)) : null
}

// The models folder of an installed slice's package, where it has one.
function modelsOf(repo, name) {
  for (const dir of [`apps/org/feats/${name}`, `apps/org/grafts/${name}`]) {
    const models = modelsAt(join(repo, dir))
    if (models) {
      return models
    }
  }
  return null
}

// The countries a slice keeps jurisdiction data for, a file each in its
// models' `jurisdictions/`, `<code>.ts`, by their ISO 3166-1 codes in
// order; null where it keeps none, so it serves every country
// (architecture.md, "Jurisdictions in the feats").
export function countriesOf(models) {
  const dir = models && join(models, 'jurisdictions')
  if (!dir || !existsSync(dir)) {
    return null
  }
  const codes = readdirSync(dir)
    .map((f) => f.match(/^([a-z]{2})\.ts$/)?.[1])
    .filter(Boolean)
    .map((c) => c.toUpperCase())
    .sort()
  return codes.length ? codes : null
}

// Each installed feat that keeps jurisdiction data and holds none for
// `country`, refused naming the feat and the country and what would fix
// it (architecture.md, "IV. Composition").
export function lacking(repo, app, country) {
  return app.feats.flatMap((name) => {
    const kept = countriesOf(modelsOf(repo, name))
    return kept && !kept.includes(country)
      ? [`${name} holds no data for ${country}, the coop's country, only for ${kept.join(', ')}: add its jurisdictions/${country.toLowerCase()}.ts, or leave it out of app.toml`]
      : []
  })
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
// its record names merged, the most specific that sets a value winning;
// refused where an installed feat keeps jurisdiction data and holds none
// for the record's country.
export function jurisdictionData(repo, app) {
  const j = app.jurisdiction
  if (typeof j?.country !== 'string' || !/^[A-Z]{2}$/.test(j.country)) {
    return { errors: [], data: {} }
  }
  const { errors, levels } = held(repo, app, j.country)
  errors.push(...lacking(repo, app, j.country))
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
