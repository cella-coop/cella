// sql: the one reading of the tree's SQL every check takes. Each text is
// parsed by libpg_query, Postgres's own parser, once a run, whichever
// tool asks for it first, and every other gets the same tree: the SQL
// check, reasons, writes and names read a file or a literal through
// `parse`, and guards, events, linking and floats read what a file's SQL
// says, its function bodies and DO blocks among it, through `trees`,
// never by a pattern over its text, so a comment, `--` or `/* */`, hides
// nothing and says nothing (enforcement.md, "How the checks read the
// SQL"). A tree is shared, so no tool writes one.

import * as pg from 'libpg-query'

await pg.loadModule?.()

// Each text's tree or why it does not parse, by the text.
const read = (into, fn) => (text) => {
  if (!into.has(text)) {
    try {
      into.set(text, { tree: fn(text) })
    } catch (error) {
      into.set(text, { error })
    }
  }
  const { tree, error } = into.get(text)
  if (error) {
    throw error
  }
  return tree
}

// A text's statements as libpg_query parses them; one that does not
// parse throws its error each time it is asked.
export const parse = read(new Map(), pg.parseSync)
// A CREATE FUNCTION statement's PL/pgSQL as libpg_query reads it.
export const parsePl = read(new Map(), pg.parsePlPgSQLSync)
// The parser as the SQL check calls it: the shared parses and the lexer.
export const lib = { parseSync: parse, parsePlPgSQLSync: parsePl, scanSync: pg.scanSync }

// The names of a list of String nodes, as a qualified name's parts.
export const strings = (list) => (list ?? []).map((n) => n.String?.sval).filter((s) => s !== undefined)

// Every node of a tree, each with the key it sits under.
export const walk = (node, visit, key = null) => {
  if (Array.isArray(node)) {
    node.forEach((n) => walk(n, visit, key))
  } else if (node && typeof node === 'object') {
    visit(key, node)
    for (const [k, v] of Object.entries(node)) {
      walk(v, visit, k)
    }
  }
}

// A DO block's body, `b` its DoStmt, as one CREATE FUNCTION statement's
// text, which PL/pgSQL reads.
export const blockText = (b) =>
  `CREATE FUNCTION pg_temp.block() RETURNS void LANGUAGE plpgsql AS $cella_block$${b.args?.find((a) => a.DefElem.defname === 'as')?.DefElem.arg?.String?.sval ?? ''}$cella_block$`

// A DO block's body, read as PL/pgSQL statement by statement.
export const block = (b) => plpgsql(blockText(b))

// PL/pgSQL keeps its statements as text: each is parsed in the mode it
// was written in. `fn` is one CREATE FUNCTION statement's text. A
// statement running SQL it is given, EXECUTE, RETURN QUERY EXECUTE, FOR
// … IN EXECUTE or OPEN … FOR EXECUTE, runs its string: one written whole
// as a literal is parsed as the SQL it is, and one built at run time, by
// format or ||, or a literal that does not parse, no check reads, so its
// tree says so, `{ dynamic: <its text> }`, for what a joined feat's
// function reads (`joined`).
export function plpgsql(fn) {
  const trees = []
  const queries = []
  const dynamic = new Set()
  walk(parsePl(fn), (key, n) => {
    if (n.PLpgSQL_expr) {
      queries.push(n.PLpgSQL_expr)
    }
    if (key === 'PLpgSQL_stmt_dynexecute' || key === 'PLpgSQL_stmt_dynfors') {
      dynamic.add(n.query?.PLpgSQL_expr)
    }
    if ((key === 'PLpgSQL_stmt_return_query' || key === 'PLpgSQL_stmt_open') && n.dynquery) {
      dynamic.add(n.dynquery.PLpgSQL_expr)
    }
  })
  for (const expr of queries) {
    const { query, parseMode } = expr
    const text = parseMode === 0 || parseMode === undefined
      ? query
      : `SELECT ${parseMode >= 3 ? query.replace(/^[^:]*:=/, '') : query}`
    const tree = parse(text)
    trees.push(tree)
    if (dynamic.has(expr)) {
      const targets = tree.stmts[0]?.stmt?.SelectStmt?.targetList ?? []
      const sql = targets.length === 1 ? targets[0].ResTarget?.val?.A_Const?.sval?.sval : undefined
      let run = null
      try {
        run = sql === undefined ? null : parse(sql)
      } catch {
        run = null
      }
      trees.push(run ?? { dynamic: query })
    }
  }
  return trees
}

// A CREATE FUNCTION's option by its name, `language` or `as`.
export const option = (fn, k) => fn.options?.find((x) => x.DefElem.defname === k)?.DefElem.arg

// Every tree a file's SQL holds, by its text: its statements', each SQL
// function's body, and each PL/pgSQL function's and DO block's, its
// declarations and the statements in it, parsed in the mode each was
// written in. None where the text does not parse, which the SQL check
// refuses, naming the file; a body that does not parse adds nothing.
const held = new Map()
export function trees(text) {
  if (held.has(text)) {
    return held.get(text)
  }
  const out = []
  let tree = null
  try {
    tree = parse(text)
  } catch {
    tree = null
  }
  if (tree) {
    out.push(tree)
    const bytes = Buffer.from(text)
    for (const { stmt, stmt_location: at = 0, stmt_len: len = 0 } of tree.stmts ?? []) {
      try {
        if (stmt.DoStmt) {
          out.push(parsePl(blockText(stmt.DoStmt)), ...block(stmt.DoStmt))
        }
        const fn = stmt.CreateFunctionStmt
        const lang = fn && option(fn, 'language')?.String?.sval
        const as = fn && strings(option(fn, 'as')?.List?.items)[0]
        if (lang === 'sql' && as) {
          out.push(parse(as))
        } else if (lang === 'plpgsql') {
          const source = bytes.subarray(at, len ? at + len : undefined).toString()
          out.push(parsePl(source), ...plpgsql(source))
        }
      } catch {
        // A body that does not parse, which the SQL check refuses.
      }
    }
  }
  held.set(text, out)
  return out
}

// Every string a file's SQL writes as a constant, in its statements and
// its bodies, in order.
export function constants(text) {
  const out = []
  for (const t of trees(text)) {
    walk(t, (key, n) => {
      if (key === 'A_Const' && typeof n.sval?.sval === 'string') {
        out.push(n.sval.sval)
      }
    })
  }
  return out
}

// Every call a file's SQL makes, by its qualified name, `cella.lets_fold`,
// with its arguments: each a string or an integer where it is written as
// one, a bare constant, and null where it is anything else.
export function calls(text) {
  const out = []
  const value = (a) => (a.A_Const ? a.A_Const.sval?.sval ?? a.A_Const.ival?.ival ?? (a.A_Const.ival ? 0 : null) : null)
  for (const t of trees(text)) {
    walk(t, (key, n) => {
      if (key === 'FuncCall') {
        out.push({ name: strings(n.funcname).join('.'), args: (n.args ?? []).map(value) })
      }
    })
  }
  return out
}
