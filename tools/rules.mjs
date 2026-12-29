// rules: a slice's rules, in its models' `rules.ts`, use only the rule
// builder (architecture/record-changes.md, "Rules, enforced twice"). The file imports
// only core's models library and its own models; each rule's `when` is an
// arrow of one parameter, the state, whose body reads that state and calls
// the builder's methods on it, with literals for values: no other name, no
// call of a function but the builder's `day` of a literal, no index, no
// `new`. So a rule is data, which a driver compiles and decide interprets
// alike. Read by `feat-check`.

import { createRequire } from 'node:module'

const ts = createRequire(import.meta.url)('typescript')

export const builder = '@cella/org-models'

// What is wrong with the rules file `path`, whose text is `text`.
export function builderOnly(path, text) {
  const problems = []
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const at = (node) => `${path}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`
  const why = `a rule's body uses only the builder, ${builder}: the state, its methods and literals (architecture/record-changes.md, "Rules, enforced twice")`
  // The names the builder's `rule` goes by here, an alias's too, and its
  // namespace's.
  const names = new Set()
  const spaces = new Set()
  // The names the builder's `day` goes by: a day a rule writes as a
  // literal, `day('2026-10-24')`.
  const days = new Set()
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s)) {
      const from = s.moduleSpecifier.text
      if (from !== builder && !from.startsWith('./')) {
        problems.push(`${at(s)}: imports ${from}; a rules file imports only ${builder} and its own models`)
      }
      const bound = s.importClause?.namedBindings
      if (from === builder && bound && ts.isNamedImports(bound)) {
        bound.elements.filter((e) => (e.propertyName ?? e.name).text === 'rule').forEach((e) => names.add(e.name.text))
        bound.elements.filter((e) => (e.propertyName ?? e.name).text === 'day').forEach((e) => days.add(e.name.text))
      } else if (from === builder && bound && ts.isNamespaceImport(bound)) {
        spaces.add(bound.name.text)
      }
    }
  }
  const builds = (call) =>
    (ts.isIdentifier(call.expression) && names.has(call.expression.text)) ||
    (ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'rule' && ts.isIdentifier(call.expression.expression) && spaces.has(call.expression.expression.text))
  const allowed = new Set([ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NumericLiteral, ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword, ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.ArrayLiteralExpression, ts.SyntaxKind.ParenthesizedExpression, ts.SyntaxKind.PropertyAccessExpression, ts.SyntaxKind.CallExpression, ts.SyntaxKind.Identifier, ts.SyntaxKind.PrefixUnaryExpression])
  // The builder's methods: a term's, a condition's and a list's.
  const methods = new Set(['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'in', 'exists', 'size', 'and', 'or', 'not', 'count', 'sum'])
  const body = (fn) => {
    const param = fn.parameters.length === 1 && ts.isIdentifier(fn.parameters[0].name) ? fn.parameters[0].name.text : null
    if (!param) {
      problems.push(`${at(fn)}: a rule's when takes one parameter, the state; ${why}`)
      return
    }
    const visit = (n) => {
      if (!allowed.has(n.kind) || (ts.isPrefixUnaryExpression(n) && n.operator !== ts.SyntaxKind.MinusToken)) {
        problems.push(`${at(n)}: ${n.getText(sf)} in a rule's when; ${why}`)
        return
      }
      if (ts.isIdentifier(n) && n.text !== param) {
        problems.push(`${at(n)}: ${n.text}, a name not the state's, in a rule's when; ${why}`)
        return
      }
      const dated =
        ts.isCallExpression(n) &&
        ((ts.isIdentifier(n.expression) && days.has(n.expression.text)) ||
          (ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'day' && ts.isIdentifier(n.expression.expression) && spaces.has(n.expression.expression.text)))
      if (dated) {
        // The builder's day, of one literal alone.
        const [v, ...rest] = n.arguments
        if (!v || rest.length || !(ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v))) {
          problems.push(`${at(n)}: ${n.getText(sf)}, a day of no literal, in a rule's when; ${why}`)
        }
        return
      }
      if (ts.isCallExpression(n) && !ts.isPropertyAccessExpression(n.expression)) {
        problems.push(`${at(n)}: ${n.expression.getText(sf)}(), a call of a function, in a rule's when; ${why}`)
        return
      }
      if (ts.isPropertyAccessExpression(n)) {
        // A field of the state, `s.amount`, and nothing deeper: a method
        // is read only where it is called.
        if (!ts.isIdentifier(n.expression) || n.expression.text !== param) {
          problems.push(`${at(n)}: ${n.getText(sf)} in a rule's when; a field is the state's own, ${param}.<field>, and a method is called; ${why}`)
        }
        return
      }
      if (ts.isCallExpression(n)) {
        // A builder's method, called on a term, a condition or a list.
        const callee = n.expression
        if (!methods.has(callee.name.text)) {
          problems.push(`${at(n)}: ${callee.name.text}(), no method of the builder, in a rule's when; ${why}`)
          return
        }
        visit(callee.expression)
        n.arguments.forEach(visit)
        return
      }
      ts.forEachChild(n, visit)
    }
    visit(fn.body)
  }
  const walk = (n) => {
    if (ts.isCallExpression(n) && builds(n)) {
      const def = n.arguments[0]
      const prop = (name) => def && ts.isObjectLiteralExpression(def) && def.properties.find((p) => p.name?.getText(sf) === name)
      const when = prop('when')
      // A rule marked sqlOnly or tsOnly says why, as a literal; one
      // marked sqlOnly has no when, its condition SQL's alone.
      const marks = ['sqlOnly', 'tsOnly'].map((m) => [m, prop(m)]).filter(([, p]) => p)
      for (const [m, p] of marks) {
        if (!ts.isPropertyAssignment(p) || !(ts.isStringLiteral(p.initializer) || ts.isNoSubstitutionTemplateLiteral(p.initializer)) || !p.initializer.text.trim()) {
          problems.push(`${at(p)}: a rule marked ${m} says why, as a literal; ${why}`)
        }
      }
      if (prop('sqlOnly')) {
        if (when) {
          problems.push(`${at(when)}: a rule marked sqlOnly has no when, its condition SQL's alone; ${why}`)
        }
        if (prop('tsOnly')) {
          problems.push(`${at(n)}: a rule is marked sqlOnly or tsOnly, never both; ${why}`)
        }
      } else if (!when || !ts.isPropertyAssignment(when) || !ts.isArrowFunction(when.initializer) || !ts.isExpression(when.initializer.body)) {
        problems.push(`${at(n)}: a rule's when is an arrow over the state, returning its condition; ${why}`)
      } else {
        body(when.initializer)
      }
    }
    ts.forEachChild(n, walk)
  }
  walk(sf)
  // The builder is called by its name, never passed, kept or renamed, so
  // every rule it builds is one this check reads.
  const held = (n) => {
    const callee = (x) => ts.isCallExpression(x.parent) && x.parent.expression === x
    if (ts.isIdentifier(n) && names.has(n.text) && !ts.isImportSpecifier(n.parent) && !callee(n)) {
      problems.push(`${at(n)}: ${n.text} is the builder's rule, which a rules file only calls; ${why}`)
    }
    if (ts.isIdentifier(n) && spaces.has(n.text) && !ts.isNamespaceImport(n.parent) && !ts.isQualifiedName(n.parent)) {
      const access = ts.isPropertyAccessExpression(n.parent) && n.parent.expression === n ? n.parent : null
      if (!access || !['rule', 'day'].includes(access.name.text) || !callee(access)) {
        problems.push(`${at(n)}: ${n.text}, the builder's namespace, is read only to call its rule or day; ${why}`)
      }
    }
    ts.forEachChild(n, held)
  }
  held(sf)
  return problems
}
