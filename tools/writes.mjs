// Foreign writes: a feat's rows change only through its own code, and a
// graft writes only its own schema, changing a feat by calling that feat's
// published write from its handler; a core library is held to the same,
// and only the notary writes the log. sql-check.mjs collects what a
// slice's or a core library's SQL still writes or triggers on a table it
// does not own, net of what a later migration drops or replaces; `scanTs`
// does the same for the SQL their TypeScript sends, and finds a call of
// the notary's write functions outside `write`. `refuse` refuses every
// one: there are no exceptions.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import * as pg from 'libpg-query'
import { code } from './layers.mjs'

// Visit statements and data-modifying CTEs. Only a qualified target can
// be checked without knowing the connection's search path.
function targets(tree) {
  const out = []
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(walk)
    for (const [kind, body] of Object.entries(node)) {
      if (['InsertStmt', 'UpdateStmt', 'DeleteStmt', 'MergeStmt'].includes(kind)) {
        out.push({ relation: body.relation, verb: 'writes' })
      } else if (kind === 'CopyStmt' && body.is_from && body.relation) {
        out.push({ relation: body.relation, verb: 'writes' })
      } else if (kind === 'TruncateStmt') {
        for (const item of body.relations ?? []) out.push({ relation: item.RangeVar, verb: 'writes' })
      } else if (kind === 'CreateTrigStmt') {
        out.push({ relation: body.relation, verb: 'triggers on' })
      }
      walk(body)
    }
  }
  walk(tree)
  return out
}

// TypeScript syntax determines which text is a literal, so a SQL-looking
// comment, regex or prose outside a literal is never read as a query.
// Each is its text and the line of the file it starts on. With `bound`, a
// span or a part naming what its file binds by `const`, in the nearest
// scope declaring that name, to a string, a choice of strings or an object
// literal whose string property it reads, renders as that string, and a
// choice as a literal for each of its strings, so SQL kept in a constant
// is read where it is sent; any other span stands in as a parameter.
const CHOICES = 16
export function literals(text, file, { bound = false } = {}) {
  const out = []
  const collect = (source, before = 0) => {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    const line = (node) => before + tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
    const visit = (node) => {
      // Treat a + chain as a single SQL candidate. A variable in the
      // chain stands in as a parameter, just like a template span.
      let parameter = 0
      let literal = false
      const resolving = new Set()
      const joined = (a, b) => a.flatMap((x) => b.map((y) => x + y))
      // Each rendering of the constant a span or a part reads, or none
      // where it reads none, or one whose renderings would be too many.
      const resolve = (part) => {
        const value = bound ? constantOf(part) : null
        if (!value || resolving.has(value)) {
          return null
        }
        resolving.add(value)
        const said = render(value, false)
        resolving.delete(value)
        return said && said.length <= CHOICES ? said : null
      }
      // Each rendering of a part; a part of a + chain that is no literal
      // stands in as a parameter at the top, and within a constant makes it
      // unread.
      const render = (part, top = true) => {
        if (ts.isBinaryExpression(part) && part.operatorToken.kind === ts.SyntaxKind.PlusToken) {
          const [left, right] = [render(part.left, top), render(part.right, top)]
          return left && right && left.length * right.length <= CHOICES ? joined(left, right) : null
        }
        if (ts.isStringLiteral(part) || ts.isNoSubstitutionTemplateLiteral(part)) {
          literal = true
          return [part.text]
        }
        if (ts.isTemplateExpression(part)) {
          literal = true
          let said = [part.head.text]
          for (const span of part.templateSpans) {
            const value = resolve(span.expression)
            said = joined(said, value && said.length * value.length <= CHOICES ? value : [`$${++parameter}`]).map((s) => s + span.literal.text)
          }
          return said
        }
        if (bound && ts.isConditionalExpression(part)) {
          const [yes, no] = [render(part.whenTrue, false), render(part.whenFalse, false)]
          return yes && no ? [...yes, ...no] : null
        }
        if (bound && (ts.isParenthesizedExpression(part) || ts.isAsExpression(part) || ts.isSatisfiesExpression(part))) {
          return render(part.expression, top)
        }
        return resolve(part) ?? (top ? [` $${++parameter} `] : null)
      }
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        const sql = render(node)
        if (literal && sql) sql.forEach((text) => out.push({ text, line: line(node) }))
        else ts.forEachChild(node, visit)
      } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) {
        render(node).forEach((text) => out.push({ text, line: line(node) }))
      } else {
        ts.forEachChild(node, visit)
      }
    }
    visit(tree)
  }
  if (file.endsWith('.svelte')) {
    for (const match of text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      const start = match.index + match[0].indexOf('>') + 1
      collect(match[1], text.slice(0, start).split('\n').length - 1)
    }
  } else {
    collect(text)
  }
  return out
}

// The value a name, or a property of one, reads where the nearest scope
// declaring the name binds it by `const`: its initializer, or the
// initializer of the property it reads of an object literal; none where
// that scope binds the name otherwise, by a parameter, a `let`, a
// destructuring, a function or an import.
const unwrapped = (e) => (e && (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) ? unwrapped(e.expression) : e)
function constantOf(part) {
  if (ts.isIdentifier(part)) {
    return unwrapped(boundAt(part, part.text))
  }
  if (ts.isPropertyAccessExpression(part) && ts.isIdentifier(part.expression) && ts.isIdentifier(part.name)) {
    const object = unwrapped(boundAt(part, part.expression.text))
    const property = object && ts.isObjectLiteralExpression(object)
      ? object.properties.find((p) => ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text === part.name.text)
      : null
    return unwrapped(property?.initializer) ?? null
  }
  return null
}
function boundAt(node, name) {
  const names = (b) => (ts.isIdentifier(b) ? [b.text] : (b.elements ?? []).flatMap((e) => (ts.isOmittedExpression(e) ? [] : names(e.name))))
  const declared = (list) => {
    for (const d of list.declarations) {
      if (names(d.name).includes(name)) {
        return ts.isIdentifier(d.name) && list.flags & ts.NodeFlags.Const ? (d.initializer ?? null) : null
      }
    }
    return undefined
  }
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isFunctionLike(at) && (at.parameters ?? []).some((p) => names(p.name).includes(name))) {
      return null
    }
    if ((ts.isForStatement(at) || ts.isForOfStatement(at) || ts.isForInStatement(at)) && at.initializer && ts.isVariableDeclarationList(at.initializer)) {
      const found = declared(at.initializer)
      if (found !== undefined) return found
    }
    if (ts.isCatchClause(at) && at.variableDeclaration && names(at.variableDeclaration.name).includes(name)) {
      return null
    }
    for (const s of at.statements ?? []) {
      if (ts.isVariableStatement(s)) {
        const found = declared(s.declarationList)
        if (found !== undefined) return found
      }
      if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s)) && s.name?.text === name) {
        return null
      }
      const clause = ts.isImportDeclaration(s) ? s.importClause : null
      const imported = clause?.namedBindings ? (ts.isNamespaceImport(clause.namedBindings) ? [clause.namedBindings] : clause.namedBindings.elements) : []
      if (clause && (clause.name?.text === name || imported.some((e) => e.name.text === name))) {
        return null
      }
    }
  }
  return null
}

// When an interpolation replaces SQL syntax rather than a value, the
// parser cannot read the whole statement. Scan its tokens with Postgres's
// own lexer instead: comments, string values and quoted identifiers retain
// their SQL meanings. A verb must start a statement (or a CTE body), not
// merely occur in a sentence about a table.
function scannedTargets(sql) {
  if (!sql.trim()) return []
  let tokens
  try {
    tokens = pg.scanSync(sql).tokens
  } catch {
    // `$${n}` in TypeScript constructs a parameter marker; its
    // standalone `$` is not itself valid SQL for Postgres's scanner.
    try {
      tokens = pg.scanSync(sql.replace(/\$\$\d+/g, ' $1 ')).tokens
    } catch {
      // An isolated prose fragment (including an unmatched apostrophe)
      // has no complete statement for the SQL lexer to scan.
      return []
    }
  }
  const out = []
  const word = (i) => tokens[i]?.text?.toUpperCase()
  const identifier = (i) => {
    const token = tokens[i]
    if (!token || (token.tokenName !== 'IDENT' && ![1, 2, 3].includes(token.keywordKind))) return null
    return token.text.startsWith('"') ? token.text.slice(1, -1).replaceAll('""', '"') : token.text.toLowerCase()
  }
  const target = (i, verb = 'writes') => {
    const schema = identifier(i)
    const name = identifier(i + 2)
    if (schema && word(i + 1) === '.' && name) {
      out.push({ relation: { schemaname: schema, relname: name }, verb })
      return i + 3
    }
    return i
  }
  for (let i = 0; i < tokens.length; i++) {
    if (i && ![';', '('].includes(word(i - 1))) continue
    const verb = word(i)
    if (verb === 'UPDATE' || verb === 'DELETE') {
      let at = i + (verb === 'DELETE' ? 2 : 1)
      if (verb === 'DELETE' && word(i + 1) !== 'FROM') continue
      if (word(at) === 'ONLY') at++
      target(at)
    } else if (verb === 'INSERT' || verb === 'MERGE') {
      if (word(i + 1) === 'INTO') target(i + 2)
    } else if (verb === 'TRUNCATE') {
      let at = i + 1
      if (word(at) === 'TABLE') at++
      do {
        if (word(at) === 'ONLY') at++
        const next = target(at)
        if (next === at) break
        at = next
        if (word(at) === '*') at++
        if (word(at) !== ',') break
        at++
      } while (at < tokens.length)
    } else if (verb === 'COPY') {
      let at = i + 1
      if (word(at) === '(') continue // COPY (query) TO is not a write.
      const start = at
      // Check FROM after the optional column list, not inside it.
      at += identifier(at) && word(at + 1) === '.' && identifier(at + 2) ? 3 : 0
      if (word(at) === '(') {
        let depth = 0
        do {
          if (word(at) === '(') depth++
          if (word(at) === ')') depth--
          at++
        } while (depth && at < tokens.length)
      }
      if (word(at) === 'FROM') target(start)
    } else if (verb === 'CREATE') {
      let at = i + 1
      if (word(at) === 'OR' && word(at + 1) === 'REPLACE') at += 2
      if (word(at) === 'CONSTRAINT') at++
      if (word(at) !== 'TRIGGER') continue
      for (at++; at < tokens.length && word(at) !== ';'; at++) {
        if (word(at) === 'ON') {
          target(at + 1, 'triggers on')
          break
        }
      }
    }
  }
  return out
}

const sources = (dir) => {
  const out = []
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    const path = join(dir, name)
    if (['_tests', '_e2e', 'node_modules'].includes(name)) {
      continue
    }
    if (statSync(path).isDirectory()) {
      out.push(...sources(path))
    } else if (/\.(ts|svelte)$/.test(name) && !/\.test\.ts$/.test(name)) {
      out.push(path)
    }
  }
  return out
}

// Each foreign write or trigger in the TypeScript of a slice's, a core
// library's or the shell's package, and each call of the notary's write
// functions: `own` is its schema, null for the shell's, which owns none.
// Only the notary writes `cella.*` (`notary`), and only `@cella/org-db`,
// whose `write` is the one path a handler writes by, calls `cella.begin`,
// `cella.rehearse`, `cella.submit`, `cella.follow` or an import's (`writer`).
export async function scanTs(repo, dir, owner, own, { notary = false, writer = false } = {}) {
  await pg.loadModule?.()
  const out = []
  for (const file of code(join(repo, dir)).flatMap((c) => sources(join(repo, dir, c)))) {
    const at = relative(repo, file)
    const where = relative(join(repo, dir), file)
    for (const { text: sql } of literals(readFileSync(file, 'utf8'), file)) {
      let found
      let tree = null
      try {
        tree = pg.parseSync(sql)
        found = targets(tree)
      } catch {
        // Do not pass a literal merely because its SET, VALUES or column
        // list could not be represented as a parameter by the parser.
        found = scannedTargets(sql)
      }
      for (const { relation, verb } of found) {
        const schema = relation?.schemaname
        if (schema === 'cella' && !notary) {
          out.push({ owner, what: `${where} ${verb} cella.${relation.relname}`, path: at, rule: 'log' })
        } else if (schema && schema !== own && schema !== 'cella') {
          out.push({ owner, what: `${where} ${verb} ${schema}.${relation.relname}`, path: at, rule: own ? undefined : 'shell' })
        }
      }
      for (const fn of writer ? [] : calls(tree, sql)) {
        out.push({ owner, what: `${where} calls cella.${fn}`, path: at, rule: 'write' })
      }
    }
  }
  return out
}

// The notary's write functions: a write opens with `cella.begin`, a dry
// run with `cella.rehearse`, a write settles with `cella.submit`, and an
// effect follows its cause by `cella.follow`; an import opens with
// `cella.begin_import` and appends its batch with `cella.submit_import`.
const settling = new Set(['begin', 'rehearse', 'submit', 'follow', 'begin_import', 'submit_import'])

// The notary's write functions a literal calls, from its parse tree, or
// its tokens where it does not parse whole.
function calls(tree, sql) {
  const out = new Set()
  if (tree) {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) return node.forEach(walk)
      for (const [kind, body] of Object.entries(node)) {
        if (kind === 'FuncCall') {
          const [schema, name] = (body.funcname ?? []).map((n) => n.String?.sval)
          if (schema === 'cella' && settling.has(name)) out.add(name)
        }
        walk(body)
      }
    }
    walk(tree)
    return [...out]
  }
  let tokens
  try {
    tokens = pg.scanSync(sql.replace(/\$\$\d+/g, ' $1 ')).tokens
  } catch {
    return []
  }
  const word = (i) => tokens[i]?.text?.toLowerCase()
  for (let i = 0; i + 3 < tokens.length; i++) {
    if (word(i) === 'cella' && word(i + 1) === '.' && settling.has(word(i + 2)) && word(i + 3) === '(') out.add(word(i + 2))
  }
  return [...out]
}

// Every foreign write found, refused.
export function refuse(found) {
  return found.map((f) =>
    f.rule === 'log'
      ? `${f.path}: ${f.owner} ${f.what}, the notary's: only the notary writes cella.*, and a slice or a core library registers there from its migrations alone`
      : f.rule === 'write'
        ? `${f.path}: ${f.owner} ${f.what}, which only write in @cella/org-db calls: a handler writes through write`
        : f.rule === 'shell'
          ? `${f.path}: ${f.owner} ${f.what}: the shell owns no schema and writes no SQL; it changes a feat by calling that feat's published write`
          : `${f.path}: ${f.owner} ${f.what}, a table it does not own: a slice writes only its own schema, and changes a feat only by calling that feat's published write`)
}
