// floats: the rule "No float path" (AGENTS.md, "Beyond the axioms";
// architecture/locales.md, "Money"). An amount, a rate or a quantity is read only
// through core's money parser, `@cella/org-db`'s money: `minor` for a
// typed amount, `decimal` for a typed rate or quantity, `whole` for an
// amount SQL gives. A slice's TypeScript and Svelte, outside its _tests/,
// never reads one by `parseFloat`, `Number` or a unary plus: those round
// a decimal to the nearest float, and take `1,5` or `2.555` without a
// word.
//
// What is money is the slice's own: the columns its SQL, and that of the
// feats a graft joins, types `cella.amount` or `numeric`, the keys its
// views show as `kind: 'money'`, and the fields its models type `money`.
// A call is refused where its argument reads one of those names, as a
// property, a string key (`r['t.burn']` reads burn), a form's
// `get('price')` or a variable of that name; `parseFloat` is refused over
// anything, since no slice reads a decimal as a float. A name built at run
// time, and a count, an id or a year read by `Number`, pass.

import ts from 'typescript'
import { strings, trees, walk } from './sql.mjs'

// Whether a type, as the parsed tree names it, is money's.
const money = (names) => ['cella.amount', 'numeric', 'pg_catalog.numeric'].includes(names.join('.'))

// The names a slice's SQL types as money, read by its parsed tree
// (tools/sql.mjs), `sql` a file's text or each file's: each column, a
// function's argument or a table it returns, and a PL/pgSQL variable,
// typed `cella.amount` or `numeric`, and each output a cast to either
// names, `…::numeric AS burn`.
export function moneyNames(sql) {
  const out = new Set()
  const cast = (r) => r?.ResTarget?.name && money(strings(r.ResTarget.val?.TypeCast?.typeName?.names)) && out.add(r.ResTarget.name.toLowerCase())
  for (const t of [sql].flat().flatMap(trees)) {
    walk(t, (key, n) => {
      if (key === 'ColumnDef' && n.colname && money(strings(n.typeName?.names))) out.add(n.colname.toLowerCase())
      if (key === 'FunctionParameter' && n.name && money(strings(n.argType?.names))) out.add(n.name.toLowerCase())
      if ((key === 'PLpgSQL_var' || key === 'PLpgSQL_rec') && /^(cella\.amount|numeric)\b/i.test(n.datatype?.PLpgSQL_type?.typname ?? '')) out.add(n.refname.toLowerCase())
      if (key === 'SelectStmt') (n.targetList ?? []).forEach(cast)
      if (['InsertStmt', 'UpdateStmt', 'DeleteStmt'].includes(key)) (n.returningList ?? []).forEach(cast)
    })
  }
  return out
}

// The names a slice's TypeScript shows or takes as money: a view's
// column, `{ key: 'total', …, kind: 'money' }`, and a form's field,
// `{ name: 'limit', …, type: 'money' }`.
export function shownMoney(text, file) {
  const out = new Set()
  each(text, file, (node) => {
    if (!ts.isObjectLiteralExpression(node)) return
    const prop = (k) => node.properties.find((p) => ts.isPropertyAssignment(p) && p.name?.getText() === k)?.initializer
    const kind = prop('kind') ?? prop('type')
    const name = prop('key') ?? prop('name')
    if (kind && ts.isStringLiteral(kind) && kind.text === 'money' && name && ts.isStringLiteral(name)) {
      out.add(name.text.toLowerCase())
    }
  })
  return out
}

// Visit each node of a source, a Svelte file's scripts and the
// expressions of its markup with their lines, calling `visit(node, line)`.
function each(text, file, visit) {
  const collect = (source, before = 0, offset = 0) => {
    let tree
    try {
      tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    } catch {
      return
    }
    const line = (node) => before + tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
    const walk = (node) => {
      visit(node, () => line(node), tree, offset)
      ts.forEachChild(node, walk)
    }
    walk(tree)
  }
  if (!file.endsWith('.svelte')) {
    return collect(text)
  }
  const lineAt = (i) => text.slice(0, i).split('\n').length - 1
  for (const m of text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    const start = m.index + m[0].indexOf('>') + 1
    collect(m[1], lineAt(start))
  }
  // The markup's expressions, `{…}` outside its scripts and styles.
  const markup = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (s) => s.replace(/[^\n]/g, ' '))
  for (let i = 0; i < markup.length; i++) {
    if (markup[i] !== '{') continue
    let depth = 0
    let j = i
    for (; j < markup.length; j++) {
      if (markup[j] === '{') depth++
      else if (markup[j] === '}' && --depth === 0) break
    }
    const inner = markup.slice(i + 1, j).replace(/^\s*[#:/@]\w*/, '')
    collect(`(${inner})`, lineAt(i))
    i = j
  }
}

// The names an expression reads: its identifiers, the properties it
// takes and the string keys it indexes or gets by, `r['t.burn']` and
// `form.get('price')` read burn and price.
function reads(node) {
  const out = []
  const walk = (n) => {
    if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) {
      out.push(n.text)
    } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const p = n.parent
      if ((p && ts.isElementAccessExpression(p) && p.argumentExpression === n) || (p && ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression.name.text === 'get')) {
        out.push(n.text.split('.').at(-1))
      }
    }
    // A call's callee is no value read: `x.toFixed(2)` reads x.
    if (ts.isCallExpression(n)) {
      walk(ts.isPropertyAccessExpression(n.expression) ? n.expression.expression : n.expression)
      n.arguments.forEach(walk)
      return
    }
    ts.forEachChild(n, walk)
  }
  walk(node)
  return out.map((s) => s.toLowerCase())
}

const parser = (name) =>
  `read it by @cella/org-db's money: whole(${name}) for an amount SQL gives, minor(${name}, currency) for one typed, decimal(${name}, places) for a rate or a quantity`

// Each float read in `file`: its line, how it reads and what, refused
// where it reads one of `names`, the slice's money.
export function floats(file, text, names) {
  const out = []
  each(text, file, (node, line) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText()
      const arg = node.arguments[0]
      if (!arg) return
      if (['parseFloat', 'Number.parseFloat', 'globalThis.parseFloat'].includes(callee)) {
        out.push({ line: line(), how: `${callee}(${arg.getText()})`, fix: parser(arg.getText()) })
      } else if (callee === 'Number') {
        const hit = reads(arg).find((n) => names.has(n))
        if (hit) out.push({ line: line(), how: `Number(${arg.getText()}), over ${hit}, money`, fix: parser(arg.getText()) })
      }
    } else if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.PlusToken) {
      const hit = reads(node.operand).find((n) => names.has(n))
      if (hit) out.push({ line: line(), how: `+${node.operand.getText()}, over ${hit}, money`, fix: parser(node.operand.getText()) })
    }
  })
  return out
}
