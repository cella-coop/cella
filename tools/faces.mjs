// The faces check: other slices reach a feat only through its public
// face, its public models, its sockets, its plugs and its view handles.
// What another slice's client may import of a feat's client is its
// `./bindings`, and of that only what core's constructors in
// `@cella/org-ui` make: a view handle, by core's specs (`collection`,
// `page`, `card`, `dashboard`) or a page's tabs (`tabs`), a plug, what it offers a socket it never
// names (`offer`), and a socket (`socket`); its components and hooks stay
// its own. The feat check reads each feat's bindings by its syntax, what
// each export is, and refuses an import of any other in a graft's, a
// plugin's or another feat's code, through the feat's package or a
// plugin's client barrel, naming the import, what it is and what to
// import instead (_corpus/doc/architecture.md, "III. Layering").

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import ts from 'typescript'

// What core's constructors make, by the call that makes it.
const made = {
  collection: 'view handle',
  page: 'view handle',
  card: 'view handle',
  dashboard: 'view handle',
  offer: 'plug',
  socket: 'socket',
  tabs: 'view handle',
  lazy: 'component',
}
const open = new Set(['view handle', 'plug', 'socket'])

const exported = (n) => ts.canHaveModifiers(n) && (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)

// What an export made by an expression is: a call of a constructor is
// what it makes, a `use*` function a hook, anything else none of these.
const what = (name, init) => {
  if (/^use[A-Z]/.test(name)) {
    return 'hook'
  }
  const callee = init && ts.isCallExpression(init) ? init.expression : null
  return (callee && ts.isIdentifier(callee) && made[callee.text]) || 'export'
}

// A feat's face: each value its bindings module exports, by name, and
// what it is. Its types are free, and a re-export of all of another
// module is read by name nowhere; a value it re-exports by name from a
// module of its own package, as a view handle from its views, is what
// that module's export is, where `read` gives that module's text.
export function face(file, text, read = () => null) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const out = new Map()
  for (const n of source.statements) {
    if (ts.isVariableStatement(n) && exported(n)) {
      for (const d of n.declarationList.declarations) {
        if (ts.isIdentifier(d.name)) {
          out.set(d.name.text, what(d.name.text, d.initializer))
        }
      }
    } else if ((ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && exported(n) && n.name) {
      out.set(n.name.text, /^use[A-Z]/.test(n.name.text) ? 'hook' : ts.isClassDeclaration(n) ? 'class' : 'export')
    } else if (ts.isExportDeclaration(n) && !n.isTypeOnly && n.exportClause && ts.isNamedExports(n.exportClause)) {
      const from = n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier) ? n.moduleSpecifier.text : ''
      for (const e of n.exportClause.elements.filter((e) => !e.isTypeOnly)) {
        const name = e.name.text
        const own = from.startsWith('.') && !from.endsWith('.svelte') && !/(^|\/)(components|hooks)\//.test(from) ? join(dirname(file), from) : null
        const there = own && read(own)
        const kind = there
          ? (face(own, there, read).get((e.propertyName ?? e.name).text) ?? 'export')
          : from.endsWith('.svelte') || /(^|\/)components\//.test(from) ? 'component' : /(^|\/)hooks\//.test(from) || /^use[A-Z]/.test(name) ? 'hook' : 'export'
        out.set(name, kind)
      }
    }
  }
  return out
}

// A component's scripts in place, everything else blanked but its lines,
// so a line read in them is the file's.
const scripted = (text) => {
  let out = ''
  let at = 0
  for (const m of text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    const start = m.index + m[0].indexOf('>') + 1
    out += text.slice(at, start).replace(/[^\n]/g, ' ') + m[1]
    at = start + m[1].length
  }
  return out + text.slice(at).replace(/[^\n]/g, ' ')
}

const kinds = { 'view handle': 'a view handle', plug: 'a plug', socket: 'a socket', component: 'a component', hook: 'a hook', class: 'a class', export: 'neither a view handle, a plug nor a socket' }

// What one module of another slice imports past a feat's face: `faces`
// maps each specifier that reaches a feat's bindings, its package's or a
// plugin's client barrel, to the feat and its face.
export function reached(file, text, faces) {
  const body = file.endsWith('.svelte') ? scripted(text) : text
  const source = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const out = []
  for (const n of source.statements) {
    if (!ts.isImportDeclaration(n) || !ts.isStringLiteral(n.moduleSpecifier) || !faces.has(n.moduleSpecifier.text)) {
      continue
    }
    const clause = n.importClause
    if (!clause || clause.isTypeOnly) {
      continue
    }
    const { feat, face } = faces.get(n.moduleSpecifier.text)
    const line = source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1
    const names = clause.namedBindings && ts.isNamedImports(clause.namedBindings)
      ? clause.namedBindings.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text)
      : clause.namedBindings
        ? [...face.keys()]
        : []
    for (const name of names.filter((name) => face.has(name) && !open.has(face.get(name)))) {
      out.push(
        `${file}:${line}: imports ${name} of ${feat}'s bindings, ${kinds[face.get(name)]}; another slice reaches a feat only through its public models, sockets, plugs and view handles: import a plug ${feat} offers instead, \`offer(…)\` in its bindings, which a plugin or a graft ties to a socket, or a view handle of its views by core's specs (architecture.md, "III. Layering")`,
      )
    }
  }
  return out
}

const sources = (repo, dir, out = []) => {
  for (const name of readdirSync(join(repo, dir))) {
    const path = join(dir, name)
    if (['node_modules', 'build', '.svelte-kit', 'dist', '_tests'].includes(name)) {
      continue
    }
    if (statSync(join(repo, path)).isDirectory()) {
      sources(repo, path, out)
    } else if (/\.(ts|svelte)$/.test(name) && !name.endsWith('.d.ts')) {
      out.push(path)
    }
  }
  return out
}

// Where a package sits: a feat of an app's `feats/` or of its core's, a
// core feat's face kept as any feat's is; a graft of its `grafts/` or of
// its core's; a plugin, `plugins/<owner>-<host>/<lang>`.
const feat = (dir) => basename(dirname(dir)) === 'feats'
const graft = (dir) => basename(dirname(dir)) === 'grafts'
const plugin = (dir) => basename(dirname(dirname(dir))) === 'plugins'

// The check over the tree, `dirs` its packages.
export function checkFaces(repo, dirs) {
  const manifest = (dir) => JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8'))
  const target = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? Object.values(v).map(target).find(Boolean) : undefined)
  // Each feat's face, by the specifier of its bindings.
  const faces = new Map()
  for (const dir of dirs.filter(feat)) {
    const pkg = manifest(dir)
    const bindings = target(pkg.exports?.['./bindings'])
    if (pkg.name && bindings && existsSync(join(repo, dir, bindings))) {
      faces.set(`${pkg.name}/bindings`, { feat: basename(dir), dir, face: face(join(dir, bindings), readFileSync(join(repo, dir, bindings), 'utf8'), (p) => (existsSync(join(repo, p)) ? readFileSync(join(repo, p), 'utf8') : null)) })
    }
  }
  // A plugin's client barrel re-exports its owner's bindings: its face.
  for (const dir of dirs) {
    const pkg = manifest(dir)
    for (const [key, value] of Object.entries(typeof pkg.exports === 'object' && pkg.exports ? pkg.exports : {})) {
      const file = target(value)
      if (!key.endsWith('/client') || !file || !existsSync(join(repo, dir, file))) {
        continue
      }
      for (const [, spec] of readFileSync(join(repo, dir, file), 'utf8').matchAll(/^export \* from '([^']+)'/gm)) {
        if (faces.has(spec)) {
          faces.set(`${pkg.name}${key.slice(1)}`, faces.get(spec))
        }
      }
    }
  }
  return dirs
    .filter((dir) => feat(dir) || graft(dir) || plugin(dir))
    .flatMap((dir) => {
      const others = new Map([...faces].filter(([, f]) => f.dir !== dir))
      return sources(repo, dir).flatMap((path) => reached(relative(repo, join(repo, path)), readFileSync(join(repo, path), 'utf8'), others))
    })
}
