// The specs check: a slice declares its views by core's four specs,
// `collection`, `page`, `card` and `dashboard` in `@cella/org-ui`, and
// exports their handles as `views`, which the shell mounts by spec
// (`mounted`); no module of a package's client app builds an `App`'s
// collections by hand. The feat check runs it over every package's app
// layer, `src/app/` or a laid-out package's `client/api/views/`, read by
// its syntax: an object literal holding `collections` is refused, naming
// the file, its line and the specs each of its collections is declared
// by instead (_corpus/doc/architecture.md, "III. Layering").

import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { home } from './layers.mjs'
import { modules } from './tabs.mjs'

const key = (name) => (ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null)

// The specs one collection of a hand-built App is declared by: its
// collection, and its page where it has one.
const specs = (name, entry) => {
  const page = ts.isObjectLiteralExpression(entry) && entry.properties.some((p) => p.name && key(p.name) === 'page')
  return [`collection('${name}', …)`, ...(page ? [`page(<its handle>, …)`] : [])].join(' and ')
}

// What one module builds by hand: each object literal holding
// `collections`, by its line, with the specs that declare each of its
// collections.
export function handBuilt(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const out = []
  const visit = (n) => {
    if (ts.isObjectLiteralExpression(n)) {
      for (const p of n.properties) {
        if (!(ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) || key(p.name) !== 'collections') {
          continue
        }
        const line = source.getLineAndCharacterOfPosition(p.getStart(source)).line + 1
        const entries =
          ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.initializer)
            ? p.initializer.properties.filter(ts.isPropertyAssignment).map((e) => specs(key(e.name), e.initializer))
            : []
        out.push(
          `${file}:${line}: builds an App's collections by hand; declare its views by core's specs in @cella/org-ui${entries.length ? `, ${entries.join('; ')}` : ''}, and export their handles as \`views\`, which the shell mounts by spec (architecture.md, "III. Layering")`,
        )
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(source)
  return out
}

// The check over every package's client app, `dirs` the packages.
export function checkSpecs(repo, dirs) {
  return dirs.flatMap((dir) =>
    modules(repo, join(dir, home(join(repo, dir), 'app'))).flatMap((path) => handBuilt(relative(repo, join(repo, path)), readFileSync(join(repo, path), 'utf8'))),
  )
}
