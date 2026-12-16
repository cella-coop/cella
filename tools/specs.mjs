// The specs check: a slice declares its views by core's four specs,
// `collection`, `page`, `card` and `dashboard` in `@cella/org-ui`, and
// exports their handles as `views`, which the shell mounts by spec
// (`mounted`); it extends another's collection by that collection's
// handle, `extend(<handle>, …)`, never by its name. No module of a
// package's client app builds an `App`'s collections or what it extends
// by hand. The feat check runs it over every package's app layer,
// `src/app/` or a laid-out package's `client/api/views/`, read by its
// syntax: an object literal holding `collections` or `extends` is
// refused, naming the file, its line and the specs or extensions each
// of its entries is declared by instead (_corpus/doc/architecture.md,
// "III. Layering" and "IV. Composition").
//
// No handle is minted from another slice's name (`minted`): over every
// package's code, `domainEvent` of `@cella/org-db` is called only in the
// plugins' generated registry, `core/registry/`, which hands each plugin
// its host's events, and `collection` of `@cella/org-ui` only by the feat
// owning the collection, once in the tree: a graft's or a plugin's call,
// a name another slice declares too, and a name that is no string are
// refused, each naming the string and the handle to import instead. A
// constructor is read however the module binds it, off its package's
// namespace too, and a use of either the check cannot follow is refused.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import ts from 'typescript'
import { clients } from './tabs.mjs'

const key = (name) => (ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null)

// The specs one collection of a hand-built App is declared by: its
// collection, and its page where it has one.
const specs = (name, entry) => {
  const page = ts.isObjectLiteralExpression(entry) && entry.properties.some((p) => p.name && key(p.name) === 'page')
  return [`collection('${name}', …)`, ...(page ? [`page(<its handle>, …)`] : [])].join(' and ')
}

const fixes = {
  collections: (entries) =>
    `builds an App's collections by hand; declare its views by core's specs in @cella/org-ui${entries.length ? `, ${entries.map(([name, e]) => specs(name, e)).join('; ')}` : ''}, and export their handles as \`views\`, which the shell mounts by spec (architecture.md, "III. Layering")`,
  extends: (entries) =>
    `extends another's collection by its name; extend it by its handle, imported from its owner's bindings${entries.length ? `, ${entries.map(([name]) => `extend(${name}, …)`).join('; ')}` : ''}, exported as \`extensions\` beside its views, or a graft's \`mounted(<name>, [], extensions)\`, which the shell mounts (architecture.md, "IV. Composition")`,
}

// What one module builds by hand: each object literal holding
// `collections` or `extends`, by its line, with the specs or the
// extensions that declare each of its entries.
export function handBuilt(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const out = []
  const visit = (n) => {
    // A column naming the collection its value's record is of by a string.
    if (ts.isPropertyAssignment(n) && ['record', 'of'].includes(key(n.name)) && ts.isStringLiteral(n.initializer) && ts.isObjectLiteralExpression(n.parent)) {
      const keys = n.parent.properties.map((p) => p.name && key(p.name))
      if (keys.includes('key') && keys.includes('label')) {
        const line = source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1
        out.push(
          `${file}:${line}: a column names the collection ${n.initializer.text} by a string; name it by its handle, imported from its owner's bindings, \`${key(n.name)}: ${n.initializer.text}.name\` (architecture.md, "IV. Composition")`,
        )
      }
    }
    if (ts.isObjectLiteralExpression(n)) {
      for (const p of n.properties) {
        const fix = (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && fixes[key(p.name)]
        if (!fix) {
          continue
        }
        const line = source.getLineAndCharacterOfPosition(p.getStart(source)).line + 1
        const entries =
          ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.initializer)
            ? p.initializer.properties.filter(ts.isPropertyAssignment).map((e) => [key(e.name), e.initializer])
            : []
        out.push(`${file}:${line}: ${fix(entries)}`)
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(source)
  return out
}

// The check over every package's client app and the collections it
// shares, `dirs` the packages.
export function checkSpecs(repo, dirs) {
  return dirs.flatMap((dir) =>
    clients(repo, dir).flatMap((path) => handBuilt(relative(repo, join(repo, path)), readFileSync(join(repo, path), 'utf8'))),
  )
}

// The constructors that mint a handle from a name, by the package that
// exports each.
const minting = { collection: '@cella/org-ui', domainEvent: '@cella/org-db' }

// A component's scripts in place, the rest blanked but its lines.
const scripted = (text) => text.replace(/<script[^>]*>([\s\S]*?)<\/script>|[^\n]/g, (m, body) => (body === undefined ? ' ' : m))

// What one module mints: each call of a minting constructor, however
// the module binds it (its own name, an alias, a member off its
// package's namespace, `ui.collection` or `db['domainEvent']`, a name a
// `const` gives either or destructures off the namespace), with the
// constructor, the name it passed, null where that is no string, and its
// line. Any other use of a constructor or of its package's namespace,
// which the check cannot follow (passed, exported, read by a computed
// key, imported at run time), is listed by what it is, `unread`, as
// `plugsOf` in tools/registry.mjs lists a plug it cannot follow.
export function minted(file, text) {
  const source = ts.createSourceFile(file, file.endsWith('.svelte') ? scripted(text) : text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const bare = (n) => (n && (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n)) ? bare(n.expression) : n)
  const named = (n) => (ts.isIdentifier(n) || ts.isStringLiteralLike(n) ? n.text : null)
  const packages = new Set(Object.values(minting))
  // The names the module binds to each constructor, and to each minting
  // package's namespace, by the package.
  const bound = new Map()
  const spaces = new Map()
  for (const n of source.statements) {
    const clause = ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && packages.has(n.moduleSpecifier.text) && !n.importClause?.isTypeOnly ? n.importClause : undefined
    const from = clause && n.moduleSpecifier.text
    const nb = clause?.namedBindings
    for (const name of [clause?.name, nb && ts.isNamespaceImport(nb) ? nb.name : undefined].filter(Boolean)) {
      spaces.set(name.text, from)
    }
    for (const e of nb && ts.isNamedImports(nb) ? nb.elements.filter((e) => !e.isTypeOnly) : []) {
      const name = named(e.propertyName ?? e.name)
      if (minting[name] === from) {
        bound.set(e.name.text, name)
      }
    }
  }
  // A member read off a namespace, `ns.x` or `ns['x']`: the namespace and
  // the name, null where its key is computed.
  const member = (n) => {
    const e = bare(n)
    const of = e && (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) ? bare(e.expression) : null
    if (!of || !ts.isIdentifier(of) || !spaces.has(of.text)) {
      return undefined
    }
    return [of.text, ts.isPropertyAccessExpression(e) ? e.name.text : ts.isStringLiteralLike(e.argumentExpression) ? e.argumentExpression.text : null]
  }
  // The constructor an expression is, or undefined.
  const maker = (n) => {
    const e = bare(n)
    const m = member(e)
    return e && ts.isIdentifier(e) ? bound.get(e.text) : m?.[1] && minting[m[1]] === spaces.get(m[0]) ? m[1] : undefined
  }
  const walk = (node, visit) => {
    visit(node)
    ts.forEachChild(node, (c) => walk(c, visit))
  }
  // A name a `const` gives a constructor or a namespace binds it too, as
  // does one destructured off the namespace, its rest the namespace still.
  const bind = (map, name, value) => !map.has(name) && Boolean(map.set(name, value))
  for (let grew = true; grew; ) {
    grew = false
    walk(source, (n) => {
      const init = ts.isVariableDeclaration(n) && n.initializer ? bare(n.initializer) : null
      if (init && ts.isIdentifier(n.name)) {
        const by = maker(init)
        grew = (by && bind(bound, n.name.text, by)) || (ts.isIdentifier(init) && spaces.has(init.text) && bind(spaces, n.name.text, spaces.get(init.text))) || grew
      } else if (init && ts.isObjectBindingPattern(n.name) && ts.isIdentifier(init) && spaces.has(init.text)) {
        const from = spaces.get(init.text)
        for (const el of n.name.elements.filter((e) => ts.isIdentifier(e.name))) {
          const key = el.propertyName ? named(el.propertyName) : el.name.text
          grew = (el.dotDotDotToken ? bind(spaces, el.name.text, from) : minting[key] === from && bind(bound, el.name.text, key)) || grew
        }
      }
    })
  }
  // Every other reference is one the check cannot follow: a constructor
  // is only called or given a name by a `const` the module keeps; a
  // namespace is only read by a literal member, a constructor only to
  // call it or name it so, given a name, or destructured by literal keys
  // into names.
  const out = []
  const line = (n) => source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1
  const unread = (n) => ({ unread: n.getText(source).replace(/\s+/g, ' ').slice(0, 60), line: line(n) })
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
      return member(p)[1] !== null && (!maker(p) || called(p))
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
      ts.isImportSpecifier(p) ||
      ts.isNamespaceImport(p) ||
      ts.isImportClause(p) ||
      ((ts.isPropertyAccessExpression(p) || ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p)) && p.name === n) ||
      (ts.isBindingElement(p) && (p.name === n || p.propertyName === n))
    )
  }
  walk(source, (n) => {
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0]) && packages.has(n.arguments[0].text)) {
      out.push(unread(n))
    } else if (ts.isIdentifier(n) && (bound.has(n.text) || spaces.has(n.text)) && !declares(n) && !typed(n)) {
      if (ts.isExportSpecifier(n.parent) || !(bound.has(n.text) ? called(n) : read(n))) {
        out.push(unread(outer(n).parent))
      }
    } else if (ts.isCallExpression(n) && maker(n.expression)) {
      const a = n.arguments[0]
      out.push({ by: maker(n.expression), name: a && ts.isStringLiteralLike(a) ? a.text : null, line: line(n) })
    }
  })
  return out
}

// The refusals over every module's mints, `sources` a list of `{ file,
// text, slice, kind }`, its slice's name and whether it is a `feat`, a
// `graft`, a `plugin`, the generated `registry` or `other` code.
export function mints(sources) {
  const out = []
  const owners = new Map()
  const declared = []
  for (const { file, text, slice, kind } of sources) {
    for (const m of minted(file, text)) {
      const at = `${file}:${m.line}`
      if (m.unread !== undefined) {
        if (kind !== 'registry') {
          out.push(
            `${at}: uses a minting constructor or its package's namespace where the check cannot read what it mints, \`${m.unread}\`; call \`collection\` or \`domainEvent\` where the module names it, by its import or a literal member off the namespace, \`ui.collection('<name>', …)\`, and pass neither on`,
          )
        }
        continue
      }
      if (m.by === 'domainEvent') {
        if (kind !== 'registry') {
          out.push(
            `${at}: mints a domain event from ${m.name === null ? 'a name' : `the string ${m.name}`}; hook it by the handle the plugin's server barrel exports, \`on(events.<name>, run)\` from \`@cella/plugin/<owner>-<host>/server\`, which \`cella registry\` writes from the host's public ops (architecture.md, "IV. Composition")`,
          )
        }
        continue
      }
      if (m.name === null) {
        out.push(`${at}: declares a collection by a name that is no string; name it by a string literal, \`collection('<name>', …)\`, so the check can read whose it is`)
      } else if (kind === 'graft' || kind === 'plugin') {
        out.push(
          `${at}: ${slice}, a ${kind}, mints the collection ${m.name} from its name; a ${kind} owns no collection: import its handle from the bindings of the feat that declares it (architecture.md, "IV. Composition")`,
        )
      } else if (kind === 'feat') {
        owners.set(m.name, [...(owners.get(m.name) ?? []), slice].filter((v, i, all) => all.indexOf(v) === i))
        declared.push({ at, slice, name: m.name })
      }
    }
  }
  for (const { at, slice, name } of declared) {
    const others = owners.get(name).filter((o) => o !== slice)
    if (others.length) {
      out.push(
        `${at}: ${slice} declares the collection ${name}, which ${others.join(' and ')} declares too; a collection is the one feat's that owns it, declared once: import its handle from its owner's bindings (architecture.md, "IV. Composition")`,
      )
    }
  }
  return out
}

const tree = (repo, dir, out = []) => {
  for (const name of readdirSync(join(repo, dir))) {
    const path = join(dir, name)
    if (['node_modules', 'build', '.svelte-kit', 'dist', '_tests', '_e2e'].includes(name)) {
      continue
    }
    if (statSync(join(repo, path)).isDirectory()) {
      tree(repo, path, out)
    } else if (/\.(ts|svelte)$/.test(name) && !name.endsWith('.d.ts')) {
      out.push(path)
    }
  }
  return out
}

// What a package is, by where it sits: a feat of an app's `feats/` or of
// its core's; a graft of its `grafts/` or of its core's; a plugin,
// `plugins/<owner>-<host>/<lang>`; the generated registry,
// `core/registry/<lang>`.
const kindOf = (dir) => {
  const up = basename(dirname(dir))
  return up === 'feats' ? ['feat', basename(dir)] : up === 'grafts' ? ['graft', basename(dir)] : basename(dirname(dirname(dir))) === 'plugins' ? ['plugin', up] : up === 'registry' ? ['registry', 'registry'] : ['other', dir]
}

// The mints check over every package's code, `dirs` the packages.
export function checkMints(repo, dirs) {
  return mints(
    dirs.flatMap((dir) => {
      const [kind, slice] = kindOf(dir)
      return tree(repo, dir).map((path) => ({ file: relative(repo, join(repo, path)), text: readFileSync(join(repo, path), 'utf8'), slice, kind }))
    }),
  )
}
