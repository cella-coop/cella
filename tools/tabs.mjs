// tabs check: a record's page shows at most four tabs, and the slice
// that owns the record's collection chooses them, in order. An extension
// places its blocks in a tab its owner's page names, and declares no tab
// of its own; what its owner gives no tab is a jump in the drawer's
// Related, which the shell draws from every collection whose rows name
// the record. The feat check runs it over every slice's client app, the
// modules of its app layer that declare an `App` or its views by core's
// specs, read by their syntax: an `App` literal's `collections` and
// `extends`, each one's `page`, each `page(<collection>, { … })`
// whose collection the module declares by `collection('<name>', …)`, and
// each page of an `extend(<handle>, { … })`, its collection the name the
// handle is bound to where its owner declares it; its
// `tabs` and every block's `tab`, each a tab's handle, `<tabs>.<id>`,
// which `tabs({ … })` in the owner's bindings makes, read as its id.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { home } from './layers.mjs'

// The most tabs a record's page shows.
export const MOST = 4

const key = (name) => (ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null)

const props = (o) =>
  o && ts.isObjectLiteralExpression(o) ? o.properties.filter(ts.isPropertyAssignment).map((p) => [key(p.name), p.initializer]) : []

const prop = (o, name) => props(o).find(([k]) => k === name)?.[1]

// A tab's id as a module names it: by its handle, `<tabs>.<id>`, or by a
// string, which ui-check refuses; null where it is neither.
const tabId = (e) =>
  e && (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) ? e.text : e && ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.name) ? e.name.text : null

// Every block's tab in a page's subtree, `tab: <tabs>.<id>` wherever it
// is set, a block mapped into a tab among them.
function placed(node) {
  const out = []
  const visit = (n) => {
    const id = ts.isPropertyAssignment(n) && key(n.name) === 'tab' ? tabId(n.initializer) : null
    if (id !== null) {
      out.push(id)
    }
    ts.forEachChild(n, visit)
  }
  visit(node)
  return out
}

// A page's declared tabs, by id, or null where they are not a list the
// check can read: of tab handles, or of `{ id, label }` literals, which
// ui-check refuses.
function declared(tabs) {
  if (!ts.isArrayLiteralExpression(tabs)) {
    return null
  }
  const ids = tabs.elements.map((t) => (ts.isPropertyAccessExpression(t) ? tabId(t) : tabId(prop(t, 'id'))))
  return ids.every((id) => id !== null) ? ids : null
}

// A page's blocks as the layout check reads them: each a component's
// name, imported by the module, and the tab it names, null for a bare
// one, which sits in the first; `name` is null where the block is not a
// name or a `{ tab, block }` literal naming one.
function entries(blocks) {
  if (!blocks) {
    return []
  }
  if (!ts.isArrayLiteralExpression(blocks)) {
    return [{ name: null, tab: null }]
  }
  return blocks.elements.map((b) => {
    if (ts.isIdentifier(b)) {
      return { name: b.text, tab: null }
    }
    const tab = prop(b, 'tab')
    const block = prop(b, 'block')
    return {
      name: block && ts.isIdentifier(block) ? block.text : null,
      tab: tabId(tab),
    }
  })
}

// A page's header actions, the component's name it is set to, or null
// where it is unset or not a name.
const component = (e) => (e && ts.isIdentifier(e) ? e.text : null)

// A module's default imports, by the name each binds, and each component
// it names through `lazy`, `const Name = lazy(() => import('./Name.svelte'))`,
// as if it imported it.
function imported(source) {
  const out = new Map()
  for (const s of source.statements) {
    if (ts.isImportDeclaration(s) && s.importClause?.name && ts.isStringLiteral(s.moduleSpecifier)) {
      out.set(s.importClause.name.text, s.moduleSpecifier.text)
    }
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        const spec = lazied(d.initializer)
        if (ts.isIdentifier(d.name) && spec) {
          out.set(d.name.text, spec)
        }
      }
    }
  }
  return out
}

// The module a `lazy(() => import('spec'))` call fetches, or none.
function lazied(e) {
  if (!e || !ts.isCallExpression(e) || !ts.isIdentifier(e.expression) || e.expression.text !== 'lazy') {
    return undefined
  }
  const f = e.arguments[0]
  const body = f && ts.isArrowFunction(f) ? f.body : undefined
  const call = body && ts.isCallExpression(body) && body.expression.kind === ts.SyntaxKind.ImportKeyword ? body : undefined
  const spec = call?.arguments[0]
  return spec && ts.isStringLiteral(spec) ? spec.text : undefined
}

// The collections a module declares by core's spec, by the name each
// handle is bound to: `const expenses = collection('expenses', { … })`.
export function collections(source) {
  const out = new Map()
  for (const s of source.statements) {
    if (!ts.isVariableStatement(s)) {
      continue
    }
    for (const d of s.declarationList.declarations) {
      const e = d.initializer
      const name = e && ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'collection' ? e.arguments[0] : undefined
      if (ts.isIdentifier(d.name) && name && (ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name))) {
        out.set(d.name.text, name.text)
      }
    }
  }
  return out
}

// What one module declares: the pages it owns, with their tabs and the
// tabs its own blocks sit in, and the pages it extends, with whether it
// declares tabs there and the tabs its blocks sit in. For the layout
// check, each page's blocks by name, and an owned page's layout and body,
// with the module's default imports; for the intent check, each page's
// and each extension's header actions by name and whether it declares
// `intends`.
export function pages(file, text) {
  const owned = []
  const extended = []
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const imports = imported(source)
  const literal = (e) => (e && (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) ? e.text : e ? null : undefined)
  const own = (slice, collection, page) => {
    const tabs = prop(page, 'tabs')
    const body = prop(page, 'body')
    owned.push({
      file,
      slice,
      collection,
      tabs: tabs ? declared(tabs) : [],
      placed: placed(page),
      layout: literal(prop(page, 'layout')),
      body: body ? (ts.isIdentifier(body) ? body.text : null) : undefined,
      blocks: entries(prop(page, 'blocks')),
      actions: component(prop(page, 'actions')),
      intends: Boolean(prop(page, 'intends')),
      imports,
    })
  }
  const handles = collections(source)
  // The names a module imports, each by the name it binds: a handle of
  // another's collection, as its owner's bindings export it.
  const named = new Map()
  for (const s of source.statements) {
    const bound = ts.isImportDeclaration(s) ? s.importClause?.namedBindings : undefined
    for (const e of bound && ts.isNamedImports(bound) ? bound.elements : []) {
      named.set(e.name.text, (e.propertyName ?? e.name).text)
    }
  }
  const add = (slice, collection, e) => {
    const page = prop(e, 'page')
    if (collection && page && ts.isObjectLiteralExpression(page)) {
      extended.push({
        file,
        slice,
        collection,
        tabs: Boolean(prop(page, 'tabs')),
        placed: placed(page),
        blocks: entries(prop(page, 'blocks')),
        actions: component(prop(page, 'actions')),
        intends: Boolean(prop(page, 'intends')),
        imports,
      })
    }
  }
  const extend = (slice, extensions) => {
    for (const [collection, e] of props(extensions)) {
      add(slice, collection, e)
    }
  }
  const called = (n, name) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === name
  const visit = (n) => {
    // A page of a collection the module declares, or imports from a
    // module of its own that does, by its handle.
    const of = called(n, 'page') && n.arguments.length === 2 && ts.isIdentifier(n.arguments[0]) ? n.arguments[0].text : null
    if (of && (handles.has(of) || named.has(of)) && ts.isObjectLiteralExpression(n.arguments[1])) {
      own(file.match(/(?:feats|grafts)\/([^/]+)\//)?.[1] ?? file, handles.get(of) ?? named.get(of), n.arguments[1])
    }
    if (ts.isObjectLiteralExpression(n) && (prop(n, 'collections') || prop(n, 'extends'))) {
      const name = prop(n, 'name')
      const slice = name && ts.isStringLiteral(name) ? name.text : file
      for (const [collection, c] of props(prop(n, 'collections'))) {
        const page = prop(c, 'page')
        if (!collection || !page || !ts.isObjectLiteralExpression(page)) {
          continue
        }
        own(slice, collection, page)
      }
      extend(slice, prop(n, 'extends'))
    }
    // An extension of another's collection, by its handle: `extend(<handle>,
    // { … })`, the handle declared here or imported, by the name it was
    // exported by, which `resolved` reads as its collection's name.
    if (called(n, 'extend') && n.arguments.length === 2 && ts.isIdentifier(n.arguments[0]) && ts.isObjectLiteralExpression(n.arguments[1])) {
      const h = n.arguments[0].text
      add(file.match(/(?:feats|grafts)\/([^/]+)\//)?.[1] ?? file, handles.get(h) ?? named.get(h) ?? h, n.arguments[1])
    }
    ts.forEachChild(n, visit)
  }
  visit(source)
  return { owned, extended, handles }
}

// Every module's declarations with each page's and each extension's
// collection read by its name: a module names a collection by the handle
// it imports, which the module declaring the collection binds to its name.
export function resolved(all) {
  const names = new Map(all.flatMap((p) => [...p.handles]))
  const read = (o) => ({ ...o, collection: names.get(o.collection) ?? o.collection })
  return all.map((p) => ({ ...p, owned: p.owned.map(read), extended: p.extended.map(read) }))
}

const fix = 'keep a tab only where its data is a genuinely different view of the record, and leave every other extender to Related'

// The refusals over every module's declarations, `sources` a list of
// `{ file, text }`: a page declaring more than four tabs, or tabs the
// check cannot read; an extension declaring a tab; a block, the owner's
// or an extension's, in a tab its owner's page does not name.
export function problems(sources) {
  const all = resolved(sources.map(({ file, text }) => pages(file, text)))
  const owners = new Map(all.flatMap((p) => p.owned).map((o) => [o.collection, o]))
  const out = []
  for (const o of owners.values()) {
    if (o.tabs === null) {
      out.push(`${o.file}: ${o.slice}'s ${o.collection} page declares its tabs other than as a list of its tabs' handles, \`[<tabs>.<id>, …]\`, which the tabs check reads`)
      continue
    }
    if (o.tabs.length > MOST) {
      out.push(`${o.file}: ${o.slice}'s ${o.collection} page declares ${o.tabs.length} tabs (${o.tabs.join(', ')}); a record's page shows at most ${MOST}: ${fix}`)
    }
  }
  const named = (o) => (o.tabs?.length ? o.tabs.join(', ') : 'none but its first')
  for (const o of owners.values()) {
    for (const t of new Set(o.placed)) {
      if (o.tabs && !o.tabs.includes(t)) {
        out.push(`${o.file}: ${o.slice} places a block of the ${o.collection} page in the tab ${t}, which the page does not declare (${named(o)}); declare it among the page's tabs`)
      }
    }
  }
  for (const e of all.flatMap((p) => p.extended)) {
    const o = owners.get(e.collection)
    if (e.tabs) {
      out.push(
        `${e.file}: ${e.slice} adds a tab of its own to the ${e.collection} page; the page's owner${o ? `, ${o.slice},` : ''} chooses its tabs: place its blocks in one it names${o ? ` (${named(o)})` : ''}, or leave its collection a jump in Related`,
      )
    }
    for (const t of new Set(e.placed)) {
      if (o?.tabs && !o.tabs.includes(t)) {
        out.push(
          `${e.file}: ${e.slice} places a block in the ${e.collection} page's tab ${t}, which its owner, ${o.slice}, does not name (${named(o)}); place it in one the owner names, or have the owner name the tab, or leave its collection a jump in Related`,
        )
      }
    }
  }
  return out
}

// The modules of a package's client app: every `.ts` under its app layer,
// `src/app/` or a laid-out package's `client/api/views/`,
// but a state class.
export const modules = (repo, dir, out = []) => {
  let names
  try {
    names = readdirSync(join(repo, dir))
  } catch {
    return out
  }
  for (const name of names) {
    const path = join(dir, name)
    if (statSync(join(repo, path)).isDirectory()) {
      modules(repo, path, out)
    } else if (name.endsWith('.ts') && !name.endsWith('.svelte.ts') && !name.endsWith('.d.ts')) {
      out.push(path)
    }
  }
  return out
}

// The check over every package's client app, `dirs` the packages.
// A package's client app, its app layer's modules, and the collections it
// shares from its bindings layer, `client/api/collections.ts`, whose
// handles its views and other slices import.
export const clients = (repo, dir) => [...modules(repo, join(dir, home(join(repo, dir), 'app'))), ...[join(dir, 'client/api/collections.ts')].filter((p) => existsSync(join(repo, p)))]

export function checkTabs(repo, dirs) {
  const sources = dirs.flatMap((dir) => clients(repo, dir).map((path) => ({ file: relative(repo, join(repo, path)), text: readFileSync(join(repo, path), 'utf8') })))
  return problems(sources)
}
