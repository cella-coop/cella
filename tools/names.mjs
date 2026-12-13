// names: the rule "Only plugins and grafts name two feats" (AGENTS.md,
// "I. Sealing"; architecture.md, "I. Sealing"). Imports, SQL files and UI
// extensions across feats are refused already, by the tree's edges,
// sql-check and the shell's registry; this holds a feat's TypeScript too,
// outside its _tests/: no literal of it is another feat's op,
// '<feat>:<noun>:<verb>' with or without `cella:`, and no query it writes
// names another feat's schema, a table, a view, a function or a type of
// it, read by Postgres's own parser, or its lexer where an interpolation
// leaves no statement to parse. A name built at run time, a port report
// handed the analytics port, which checks it against the catalog, and a
// word in prose are no such literal and pass.

import * as pg from 'libpg-query'
import { literals } from './writes.mjs'

const op = /^(?:cella:)?([a-z]+):[a-z][a-z_-]*:[a-z][a-z_-]*$/
const verbs = new Set(['SELECT', 'WITH', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'CALL', 'TABLE', 'VALUES'])

// The schemas a statement qualifies a name by: a relation's, a function's
// and a type's.
function schemas(tree) {
  const out = []
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(walk)
    if (node.RangeVar?.schemaname) out.push(node.RangeVar.schemaname)
    for (const key of ['funcname', 'names']) {
      if (Array.isArray(node[key]) && node[key].length > 1 && node[key][0].String) out.push(node[key][0].String.sval)
    }
    Object.values(node).forEach(walk)
  }
  walk(tree)
  return out
}

// The same read by the lexer, from a literal whose first word starts a
// statement: each `<schema>.<name>` it holds.
function scanned(sql) {
  let tokens
  try {
    tokens = pg.scanSync(sql.replace(/\$\$\d+/g, ' $1 ')).tokens
  } catch {
    return []
  }
  if (!verbs.has(tokens[0]?.text?.toUpperCase())) return []
  const name = (t) => t && (t.tokenName === 'IDENT' || [1, 2, 3].includes(t.keywordKind))
  return tokens.flatMap((t, i) => (name(t) && tokens[i + 1]?.text === '.' && name(tokens[i + 2]) ? [t.text.toLowerCase()] : []))
}

// Each place `file`, a source of the feat `own`, names one of `others`,
// the other feats of its app: its line, the feat and how.
export async function naming(file, text, own, others) {
  await pg.loadModule?.()
  const out = []
  for (const { text: literal, line } of literals(text, file)) {
    const called = literal.match(op)?.[1]
    if (called && called !== own && others.has(called)) {
      out.push({ line, feat: called, how: `its op '${literal}'` })
      continue
    }
    let found
    try {
      found = schemas(pg.parseSync(literal))
    } catch {
      found = scanned(literal)
    }
    for (const schema of new Set(found)) {
      if (schema !== own && others.has(schema)) out.push({ line, feat: schema, how: `its schema, ${schema}.*, in a query` })
    }
  }
  return out
}
