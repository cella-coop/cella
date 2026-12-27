import { isSqlOnly, type Declared, type Expr, type Rule } from '@cella/org-models'

// The rule compiler to SQL: what a pg driver hands its rules to
// (architecture/record-changes.md, "Rules, enforced twice"). A rule's tree compiles to
// the predicate under which its guard refuses, the negation of what must
// hold, pushed down to its comparisons, so it reads as a guard's `WHEN`
// is written: `NOT (a = b AND c)` is `a <> b OR NOT c`. SQL's three-valued
// logic is the builder's, so the negation keeps every unknown unknown.

// Where a field of the state sits in the guard's SQL: an expression, and
// whether it is never null where a rule reads it. A field never null
// compares with `=`; one that may be null with `IS NOT DISTINCT FROM`,
// CEL's equality, missing equal to missing. A list is read from rows:
// `from` names them, as a `FROM` clause, and `fields` each of their
// fields. A column a rule orders with `<`, `<=`, `>` or `>=` names its
// type, a number or a date: a string orders by SQL's collation, never as
// TypeScript orders it, so an order over any other column is refused.
export type Column = { sql: string; notNull?: boolean; type?: Ordered } | { from: string; fields: Record<string, string> }

export type Columns<S> = { readonly [K in keyof S & string]-?: Column }

// What an order holds between: numbers, or dates.
export type Ordered = 'number' | 'date'

const precedence = { or: 1, and: 2, not: 3, compare: 4, atom: 5 } as const

// A compiled expression, and what it orders as where it orders at all: a
// string literal as a date, since the builder orders no other string.
type Sql = { text: string; prec: number; notNull: boolean; type?: Ordered }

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
      return { text: c.sql, prec: precedence.atom, notNull: Boolean(c.notNull), type: c.type }
    }
    case 'value': {
      const type = typeof e.value === 'number' ? 'number' : typeof e.value === 'string' ? 'date' : undefined
      return { text: literal(e.value), prec: precedence.atom, notNull: e.value !== null, type }
    }
    case 'size': {
      const of = at(e.of)
      // A string's length alone: a number or a date has no characters
      // SQL and TypeScript write alike.
      if (of.type) {
        throw new Error(`a rule measures the size of a string alone: ${of.text}`)
      }
      return { text: `char_length(${of.text})`, prec: precedence.atom, notNull: of.notNull, type: 'number' }
    }
    case 'count':
      return { text: `(SELECT count(*) FROM ${list(columns, e.list).from})`, prec: precedence.atom, notNull: true, type: 'number' }
    case 'sum': {
      const l = list(columns, e.list)
      const f = l.fields[e.field]
      if (!f) {
        throw new Error(`no column for ${e.list}'s field ${e.field}`)
      }
      return { text: `(SELECT coalesce(sum(${f}), 0) FROM ${l.from})`, prec: precedence.atom, notNull: true, type: 'number' }
    }
    case 'compare': {
      const [a, b] = [at(e.left), at(e.right)]
      // An order holds between two numbers or two dates, never over a
      // column that names neither.
      if (e.op !== '==' && e.op !== '!=' && (!a.type || a.type !== b.type)) {
        throw new Error(`a rule orders numbers or dates alone, of one type: ${a.text} ${e.op} ${b.text}`)
      }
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

// A guard a slice's SQL registers in `cella.guard`, as its pg driver
// lists it: the function, as `<schema>.<name>`, the commands it judges,
// and the columns its rules read there. Its `WHEN`s are its rules on
// those commands, compiled in their order: each rule's, or, for a rule
// marked `sqlOnly`, one its SQL writes by hand; a rule marked `tsOnly`
// has none. Where another guard of the slice judges one of its commands
// too, it names its own `rules`, and is held to those alone. A guard SQL
// alone writes, not as a `CASE` of `WHEN`s over its rules, is listed
// `sqlOnly` whole, with why.
export type Guard<S = Record<string, unknown>> = { fn: string; on: readonly string[]; columns: Columns<S>; rules?: readonly Declared[] } | { fn: string; sqlOnly: string }

// The `WHEN`s of a guard on `op`, in order: each rule judging it,
// compiled, or null where a rule marked `sqlOnly` has its `WHEN` written
// by hand.
export function whens<S>(rules: readonly Declared[], op: string, columns: Columns<S>): (string | null)[] {
  return rules
    .filter((r) => r.on.includes(op) && (isSqlOnly(r) || r.tsOnly === undefined))
    .map((r) => (isSqlOnly(r) ? null : refusing(r, columns)))
}

// What a rule refuses in, as SQL: the guard's `THEN`, the words `said`
// writes in TypeScript, `<reason>. <fix>`, each `{field}` its column as
// text, coalesced to `none`: a `THEN` that came out null would let the
// write stand. A placeholder naming a field no column maps, or a list, is
// refused as it compiles.
export function saying<S>(rule: Declared, columns: Columns<S>): string {
  const words = `${rule.refuse.reason}. ${rule.refuse.fix}`
  const parts: string[] = []
  let at = 0
  for (const m of words.matchAll(/\{(\w+)\}/g)) {
    if (m.index > at) {
      parts.push(quote(words.slice(at, m.index)))
    }
    const c = column(columns as Columns<Record<string, unknown>>, m[1])
    if ('from' in c) {
      throw new Error(`${m[1]} is a list, and a rule's words name a value alone`)
    }
    const text = /^[A-Za-z_][\w.]*(\([^()]*\))?$/.test(c.sql) ? `${c.sql}::text` : `(${c.sql})::text`
    parts.push(`coalesce(${text}, 'none')`)
    at = m.index + m[0].length
  }
  if (at < words.length) {
    parts.push(quote(words.slice(at)))
  }
  return parts.join(' || ')
}
