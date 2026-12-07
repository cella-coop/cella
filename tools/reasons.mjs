// Reasons: a reason the log keeps names no person (architecture.md,
// "Guards", Actionable). A guard's reason, and every other sentence the
// tree's SQL builds by `||` from prose, shows a person's identifier, name
// or contact details nowhere: it names the role, the holder, the member,
// the approver, and the values it read that are not people's. The check
// reads each SQL function of the tree with libpg_query, Postgres's own
// parser, and each `||` whose chain holds prose (a string with a space in
// it), and refuses an operand that shows a person-bearing column or
// payload field (`PERSON`), or `cella.actor()`. What an operand shows is
// what reaches the text: through `||`, coalesce, a CASE's results, a cast,
// a subquery's targets and the functions that pass their text on (`SHOWN`);
// a condition, a subquery's FROM and WHERE, and another function's
// arguments are read, not shown. It reads the TypeScript's
// `refusal(\`...\`)` alike, by each `${...}`'s last name, and a trigger's
// `RAISE EXCEPTION` by its `%` arguments. A record whose id
// is a person's, or a column whose name does not say whose it is, it does
// not see: review holds those.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// The columns and payload fields that hold a person, by their last name.
export const PERSON = new Set([
  'member', 'members', 'holder', 'worker', 'address', 'author', 'approver', 'recorder', 'owner', 'decider',
  'person', 'actor', 'whose', 'candidate', 'subject', 'contributor', 'contributors', 'applicant', 'employee',
  'invitee', 'signer', 'voter', 'email', 'phone', 'grantee_person',
])

// The columns a function reads by a person-bearing name that hold no
// person, by function, each with why.
export const ASIDE = {
  // What a mandate is granted over is a circle.
  'motion.grant_flaw': ['v.subject'],
  // A motion's author is a grantee: its circle, or a role.
  'motion.authored': ['d.author', 'p.author'],
  // The circle that decides, and the circle it arranges.
  'membership_motion.arrange_flaw': ['arrange_flaw.decider', 'arrange_flaw.subject'],
  'membership_motion.install_root_flaw': ['install_root_flaw.decider'],
  // A RAISE's: the slice that registers a setting; a motion's author.
  raise: ['register_setting.owner', 'old.author'],
}

// The functions whose text is their arguments': what they are given they
// show.
const SHOWN = new Set([
  'coalesce', 'nullif', 'left', 'right', 'upper', 'lower', 'initcap', 'trim', 'btrim', 'ltrim', 'rtrim',
  'concat', 'concat_ws', 'format', 'string_agg', 'array_to_string', 'array_agg', 'to_char', 'split_part',
  'substr', 'substring', 'replace', 'min', 'max', 'lpad', 'rpad', 'quote_literal', 'text',
])

const sval = (n) => n?.String?.sval
const names = (list) => (list ?? []).map(sval).filter((s) => s !== undefined)
const op = (n) => n?.A_Expr?.kind === 'AEXPR_OP' && names(n.A_Expr.name).at(-1)

// What `node` shows of a person, as the names it shows them by.
export function shows(node, out = []) {
  if (!node || typeof node !== 'object') {
    return out
  }
  if (node.A_Expr && (op(node) === '||')) {
    shows(node.A_Expr.lexpr, out)
    shows(node.A_Expr.rexpr, out)
  } else if (node.A_Expr && (op(node) === '->>' || op(node) === '->')) {
    const field = node.A_Expr.rexpr?.A_Const?.sval?.sval
    if (field && PERSON.has(field)) {
      out.push(`->> '${field}'`)
    }
  } else if (node.A_Expr?.kind === 'AEXPR_NULLIF') {
    // nullif(a, b) shows a.
    shows(node.A_Expr.lexpr, out)
  } else if (node.MinMaxExpr) {
    node.MinMaxExpr.args.forEach((a) => shows(a, out))
  } else if (node.A_Indirection) {
    // (x).member shows the field it selects, and p.members[1] what its
    // base holds: the base is walked, and each subscript.
    const f = names(node.A_Indirection.indirection)
    if (PERSON.has(f.at(-1))) {
      out.push(`.${f.at(-1)}`)
    }
    shows(node.A_Indirection.arg, out)
    for (const i of node.A_Indirection.indirection ?? []) {
      shows(i.A_Indices?.lidx, out)
      shows(i.A_Indices?.uidx, out)
    }
  } else if (node.ColumnRef) {
    const f = names(node.ColumnRef.fields)
    if (PERSON.has(f.at(-1))) {
      out.push(f.join('.'))
    }
  } else if (node.FuncCall) {
    const f = names(node.FuncCall.funcname)
    if (f.join('.') === 'cella.actor') {
      out.push('cella.actor()')
    } else if (SHOWN.has(f.at(-1))) {
      const args = node.FuncCall.args ?? []
      ;(['string_agg', 'split_part', 'left', 'right', 'substr', 'substring', 'to_char'].includes(f.at(-1)) ? args.slice(0, 1) : args).forEach((a) => shows(a, out))
    }
  } else if (node.CoalesceExpr) {
    node.CoalesceExpr.args.forEach((a) => shows(a, out))
  } else if (node.CaseExpr) {
    ;(node.CaseExpr.args ?? []).forEach((w) => shows(w.CaseWhen?.result, out))
    shows(node.CaseExpr.defresult, out)
  } else if (node.TypeCast) {
    shows(node.TypeCast.arg, out)
  } else if (node.SubLink) {
    for (const t of node.SubLink.subselect?.SelectStmt?.targetList ?? []) {
      shows(t.ResTarget?.val, out)
    }
  }
  return out
}

// Whether a `||` chain holds prose: a string with a space in it.
function prose(node) {
  if (node?.A_Const?.sval?.sval !== undefined) {
    return /\s/.test(node.A_Const.sval.sval)
  }
  if (op(node) === '||') {
    return prose(node.A_Expr.lexpr) || prose(node.A_Expr.rexpr)
  }
  if (node?.CoalesceExpr) {
    return node.CoalesceExpr.args.some(prose)
  }
  return false
}

// Whether a `||` chain builds SQL, not a sentence: a string of it opens
// with a statement's or a clause's keyword.
function statement(node) {
  if (node?.A_Const?.sval?.sval !== undefined) {
    return /^\W*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH|UNION|FROM|WHERE|GROUP|ORDER)\b/.test(node.A_Const.sval.sval)
  }
  return op(node) === '||' && (statement(node.A_Expr.lexpr) || statement(node.A_Expr.rexpr))
}

// Every `||` chain of a tree, at its top: a `||` whose parent is not one.
function chains(node, out = []) {
  if (!node || typeof node !== 'object') {
    return out
  }
  if (Array.isArray(node)) {
    node.forEach((n) => chains(n, out))
    return out
  }
  if (op(node) === '||') {
    out.push(node)
    // Its operands, but the chain's own links.
    const links = (n) => (op(n) === '||' ? [...links(n.A_Expr.lexpr), ...links(n.A_Expr.rexpr)] : [n])
    links(node).forEach((n) => chains(n, out))
    return out
  }
  Object.values(node).forEach((v) => chains(v, out))
  return out
}

// The person names one function body's reasons show, each with its byte
// offset in the body's text.
export function named(tree) {
  const out = []
  for (const c of chains(tree)) {
    if (!prose(c) || statement(c)) {
      continue
    }
    for (const n of new Set(shows(c))) {
      out.push({ name: n, at: c.A_Expr.location ?? 0 })
    }
  }
  return out
}

// Every `.sql` file of the tree's slices and cores, but tests and the
// notary's extension scripts, whose versions are released.
function sqlFiles(repo, dir, out = []) {
  for (const e of readdirSync(join(repo, dir), { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      if (!['node_modules', '_tests', '_e2e', 'rs', 'build', 'ts', 'src'].includes(e.name)) {
        sqlFiles(repo, p, out)
      }
    } else if (e.name.endsWith('.sql') && /\/sql\//.test(`/${p}`)) {
      out.push(p)
    }
  }
  return out
}

function tsFiles(repo, dir, out = []) {
  for (const e of readdirSync(join(repo, dir), { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      if (!['node_modules', '_tests', '_e2e', 'build', '.svelte-kit'].includes(e.name)) {
        tsFiles(repo, p, out)
      }
    } else if (/\.(ts|mjs|js)$/.test(e.name) && !/\.test\.|\.d\.ts$/.test(e.name)) {
      out.push(p)
    }
  }
  return out
}

const lineOf = (text, at) => text.slice(0, at).split('\n').length

// The reasons of one SQL file that name a person, as `path:line: ...`.
export function sqlReasons(parse, path, text) {
  const out = []
  let tree
  try {
    tree = parse(text)
  } catch {
    return out
  }
  const bytes = Buffer.from(text)
  for (const { stmt } of tree.stmts) {
    const fn = stmt.CreateFunctionStmt
    if (!fn) {
      continue
    }
    const opt = (k) => fn.options?.find((x) => x.DefElem.defname === k)?.DefElem.arg
    if (opt('language')?.String?.sval !== 'sql') {
      continue
    }
    const fname = names(fn.funcname).join('.')
    const atomic = fn.sql_body
    const body = names(opt('as')?.List?.items)[0]
    let found = []
    let base = 0
    if (atomic) {
      found = named(atomic)
    } else if (body) {
      try {
        found = named(parse(body))
      } catch {
        continue
      }
      base = Buffer.from(text.slice(0, Math.max(text.indexOf(body), 0))).length
    }
    for (const { name, at } of found) {
      if (ASIDE[fname]?.includes(name)) {
        continue
      }
      const line = bytes.subarray(0, base + at).toString().split('\n').length
      out.push(`${path}:${line}: ${fname} builds a reason that shows ${name}, a person: name the role (the member, the holder, the approver) and the values it read that are not people's (architecture.md, "Guards")`)
    }
  }
  // A trigger's RAISE is a reason too: a write it refuses is refused with
  // it, and a forgone effect keeps it. Its `%` arguments are what it shows,
  // read as a SELECT's targets by the same walker as a sentence. The
  // notary's own faults, `cella: ...`, are no write's reason.
  for (const m of text.matchAll(/\bRAISE\s+EXCEPTION\s+'(?!cella: )(?:[^']|'')*'((?:[^;'"]|'(?:[^']|'')*')*?)(?:\bUSING\b[^;]*)?;/gi)) {
    const args = m[1].replace(/^\s*,/, '').trim()
    if (!args) {
      continue
    }
    const line = text.slice(0, m.index).split('\n').length
    let targets
    try {
      targets = parse(`SELECT ${args}`).stmts[0].stmt.SelectStmt.targetList
    } catch {
      out.push(`${path}:${line}: a RAISE whose arguments the check cannot read: write them as expressions a SELECT takes`)
      continue
    }
    for (const t of targets) {
      for (const name of new Set(shows(t.ResTarget?.val))) {
        if (!ASIDE.raise.includes(name)) {
          out.push(`${path}:${line}: a RAISE shows ${name}, a person: name the role (the member, the holder, the approver) and the values it read that are not people's (architecture.md, "Guards")`)
        }
      }
    }
  }
  return [...new Set(out)]
}

// The refusals of one TypeScript file that name a person.
export function tsReasons(path, text) {
  const out = []
  for (const m of text.matchAll(/\brefusal\(\s*`((?:[^`\\]|\\.)*)`/g)) {
    for (const e of m[1].matchAll(/\$\{([^}]*)\}/g)) {
      // Any name the expression reads: lower(input.member) shows one too.
      if ([...e[1].matchAll(/[A-Za-z_]\w*/g)].some(([w]) => PERSON.has(w))) {
        out.push(`${path}:${lineOf(text, m.index)}: a refusal shows \${${e[1].trim()}}, a person: name the role and the values that are not people's (architecture.md, "Guards")`)
      }
    }
  }
  return out
}

// Every reason of the tree that names a person.
export async function personal(repo, apps = ['apps/org']) {
  const lib = await import('libpg-query')
  await lib.loadModule?.()
  const out = []
  for (const app of apps.filter((a) => existsSync(join(repo, a)))) {
    for (const p of sqlFiles(repo, app)) {
      out.push(...sqlReasons(lib.parseSync, p, readFileSync(join(repo, p), 'utf8')))
    }
    for (const p of tsFiles(repo, app)) {
      out.push(...tsReasons(p, readFileSync(join(repo, p), 'utf8')))
    }
  }
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = await personal(process.cwd())
  console.log(errors.join('\n') || 'reasons: none names a person')
  process.exit(errors.length ? 1 : 0)
}
