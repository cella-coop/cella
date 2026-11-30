import type { Expr, Rule } from '@cella/org-models'

// The rule compiler to SQL: what a pg driver hands its rules to
// (architecture.md, "Rules, enforced twice"). A rule's tree compiles to
// the predicate under which its guard refuses, the negation of what must
// hold, pushed down to its comparisons, so it reads as a guard's `WHEN`
// is written: `NOT (a = b AND c)` is `a <> b OR NOT c`. SQL's three-valued
// logic is the builder's, so the negation keeps every unknown unknown.

// Where a field of the state sits in the guard's SQL: an expression, and
// whether it is never null where a rule reads it. A field never null
// compares with `=`; one that may be null with `IS NOT DISTINCT FROM`,
// CEL's equality, missing equal to missing. A list is read from rows:
// `from` names them, as a `FROM` clause, and `fields` each of their
// fields.
export type Column = { sql: string; notNull?: boolean } | { from: string; fields: Record<string, string> }

export type Columns<S> = { readonly [K in keyof S & string]-?: Column }

const precedence = { or: 1, and: 2, not: 3, compare: 4, atom: 5 } as const

type Sql = { text: string; prec: number; notNull: boolean }

const quote = (v: string) => `'${v.replaceAll("'", "''")}'`

// The values of a membership test, never none: `IN ()` is no SQL.
const values = (list: readonly unknown[]): string => {
  if (!list.length) {
    throw new Error('a rule tests a term in a list of one value at least')
  }
  return list.map(literal).join(', ')
}

const literal = (v: unknown): string =>
  v === null ? 'NULL' : typeof v === 'string' ? quote(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v)

const flip = { '==': '!=', '!=': '==', '<': '>=', '<=': '>', '>': '<=', '>=': '<' } as const

// The negation of a condition, pushed to its leaves: De Morgan's laws and
// each comparison's converse hold in three-valued logic.
function negate(e: Expr): Expr {
  switch (e.kind) {
    case 'compare':
      return { ...e, op: flip[e.op] }
    case 'and':
      return { kind: 'or', left: negate(e.left), right: negate(e.right) }
    case 'or':
      return { kind: 'and', left: negate(e.left), right: negate(e.right) }
    case 'not':
      return e.of
    default:
      return { kind: 'not', of: e }
  }
}

function column(columns: Columns<Record<string, unknown>>, name: string): Column {
  const c = columns[name]
  if (!c) {
    throw new Error(`no column for the rule's field ${name}`)
  }
  return c
}

function list(columns: Columns<Record<string, unknown>>, name: string) {
  const c = column(columns, name)
  if (!('from' in c)) {
    throw new Error(`${name} is a value, not a list a rule folds over`)
  }
  return c
}

const wrap = (s: Sql, at: number) => (s.prec < at ? `(${s.text})` : s.text)

function sql(e: Expr, columns: Columns<Record<string, unknown>>): Sql {
  const at = (x: Expr) => sql(x, columns)
  switch (e.kind) {
    case 'field': {
      const c = column(columns, e.name)
      if ('from' in c) {
        throw new Error(`${e.name} is a list, read through count or sum`)
      }
      return { text: c.sql, prec: precedence.atom, notNull: Boolean(c.notNull) }
    }
    case 'value':
      return { text: literal(e.value), prec: precedence.atom, notNull: e.value !== null }
    case 'size': {
      const of = at(e.of)
      return { text: `char_length(${of.text})`, prec: precedence.atom, notNull: of.notNull }
    }
    case 'count':
      return { text: `(SELECT count(*) FROM ${list(columns, e.list).from})`, prec: precedence.atom, notNull: true }
    case 'sum': {
      const l = list(columns, e.list)
      const f = l.fields[e.field]
      if (!f) {
        throw new Error(`no column for ${e.list}'s field ${e.field}`)
      }
      return { text: `(SELECT coalesce(sum(${f}), 0) FROM ${l.from})`, prec: precedence.atom, notNull: true }
    }
    case 'compare': {
      const [a, b] = [at(e.left), at(e.right)]
      const both = a.notNull && b.notNull
      const op =
        e.op === '==' ? (both ? '=' : 'IS NOT DISTINCT FROM') : e.op === '!=' ? (both ? '<>' : 'IS DISTINCT FROM') : e.op
      return { text: `${wrap(a, precedence.atom)} ${op} ${wrap(b, precedence.atom)}`, prec: precedence.compare, notNull: true }
    }
    case 'in': {
      const item = at(e.item)
      return { text: `${wrap(item, precedence.atom)} IN (${values(e.list)})`, prec: precedence.compare, notNull: true }
    }
    case 'has':
      return { text: `${wrap(at(e.of), precedence.atom)} IS NOT NULL`, prec: precedence.compare, notNull: true }
    case 'and':
    case 'or': {
      const p = precedence[e.kind]
      return { text: `${wrap(at(e.left), p)} ${e.kind.toUpperCase()} ${wrap(at(e.right), p)}`, prec: p, notNull: true }
    }
    case 'not': {
      // NOT of a membership or a presence reads as SQL writes it.
      if (e.of.kind === 'in') {
        const item = at(e.of.item)
        return { text: `${wrap(item, precedence.atom)} NOT IN (${values(e.of.list)})`, prec: precedence.compare, notNull: true }
      }
      if (e.of.kind === 'has') {
        return { text: `${wrap(at(e.of.of), precedence.atom)} IS NULL`, prec: precedence.compare, notNull: true }
      }
      return { text: `NOT ${wrap(at(e.of), precedence.compare)}`, prec: precedence.not, notNull: true }
    }
  }
}

// The SQL under which a rule refuses: its guard's `WHEN`, over the
// columns the driver maps its state's fields to.
export function refusing<S>(rule: Rule, columns: Columns<S>): string {
  return sql(negate(rule.when), columns as Columns<Record<string, unknown>>).text
}

// The SQL of a condition as it is, unnegated.
export function compiled<S>(e: Expr, columns: Columns<S>): string {
  return sql(e, columns as Columns<Record<string, unknown>>).text
}
