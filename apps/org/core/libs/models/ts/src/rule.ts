// The rule builder: a rule is data, an expression tree a feat declares
// once in its models' `rules.ts` (architecture/record-changes.md, "Rules, enforced
// twice"). Its tree follows CEL's operators: the comparisons, `&&`, `||`,
// `!`, `has()`, `in`, `size`, and `sum` and `count` over a list the state
// declares. `decide` interprets a rule here, in TypeScript; a driver
// compiles the same tree to its own language, the pg driver to SQL
// (`@cella/org-db`'s `refusing`).
//
// A rule's `when` is what must hold for the write to stand: it refuses
// when its condition is false. Its logic is three-valued, as SQL's is: a
// comparison or a list test over a missing value is unknown, and an
// unknown condition refuses nothing, so the TypeScript and the SQL a rule
// compiles to refuse and allow alike. A number is whole, as cents are. `==` and `!=` are CEL's, missing
// equal to missing, never unknown.
//
// What SQL and TypeScript would judge apart, a rule refuses as it is
// built: `<`, `<=`, `>` and `>=` order numbers and days alone, never
// strings, which SQL orders by collation and TypeScript by code unit;
// `size` measures a string alone; `sum` folds a field of numbers alone.

export type Value = string | number | boolean | null

// A day, written `YYYY-MM-DD`: a string a rule orders as SQL orders a
// date, since the ISO form sorts as its days do. `day` makes one, and a
// day compares only with a day. A day is one of the calendar's, from the
// year 1, as Postgres reads a date: never `2026-02-30`, nor the year 0.
declare const isDay: unique symbol
export type Day = string & { readonly [isDay]: true }

const iso = /^\d{4}-\d{2}-\d{2}$/

const isIso = (v: string) => {
  const t = iso.test(v) && v >= '0001-01-01' ? Date.parse(`${v}T00:00:00Z`) : NaN
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v
}

export const day = (v: string): Day => {
  if (!isIso(v)) {
    throw new Error(`a day is written YYYY-MM-DD: ${v}`)
  }
  return v as Day
}

export type Compare = '==' | '!=' | '<' | '<=' | '>' | '>='

export type Expr =
  | { kind: 'field'; name: string }
  | { kind: 'value'; value: Value }
  | { kind: 'compare'; op: Compare; left: Expr; right: Expr }
  | { kind: 'in'; item: Expr; list: Exclude<Value, null>[] }
  | { kind: 'has'; of: Expr }
  | { kind: 'size'; of: Expr }
  | { kind: 'count'; list: string }
  | { kind: 'sum'; list: string; field: string }
  | { kind: 'and' | 'or'; left: Expr; right: Expr }
  | { kind: 'not'; of: Expr }

// What a refusal says: why, and what would let the write stand.
export interface Refusal {
  reason: string
  fix: string
}

// A rule: the commands it judges, by their ids, the condition that must
// hold, as a tree, and what it says when it does not. One marked
// `tsOnly`, with why, has no SQL: decide enforces it alone, and no guard
// runs it.
export interface Rule {
  on: readonly string[]
  when: Expr
  refuse: Refusal
  tsOnly?: string
}

// A rule marked `sqlOnly`, with why: its condition is SQL's alone, a
// `WHEN` its guard writes by hand at its place in the order, as one over
// several records or over what the notary alone reads is. Decide passes
// over it; the notary enforces it. Its refusal is declared all the same.
export interface SqlOnly {
  on: readonly string[]
  sqlOnly: string
  refuse: Refusal
}

// What a slice's rules file declares: rules, and rules SQL alone holds.
export type Declared = Rule | SqlOnly

export const isSqlOnly = (r: Declared): r is SqlOnly => 'sqlOnly' in r

// A condition: a term that is true or false, or unknown, joined by
// CEL's `&&`, `||` and `!`.
export class Cond {
  readonly expr: Expr
  constructor(expr: Expr) {
    this.expr = expr
  }
  and = (c: Cond): Cond => new Cond({ kind: 'and', left: this.expr, right: c.expr })
  or = (c: Cond): Cond => new Cond({ kind: 'or', left: this.expr, right: c.expr })
  not = (): Cond => new Cond({ kind: 'not', of: this.expr })
}

// What a term compares with: a term or a value of its own type, never
// another, which SQL would coerce and TypeScript would not.
type Operand<T> = Term<T> | T

// A number is whole, as an amount in cents or a count is, so TypeScript
// and SQL compare and sum it alike.
const whole = (v: unknown): unknown => {
  if (typeof v === 'number' && !Number.isSafeInteger(v)) {
    throw new Error(`a rule reads whole numbers alone, as cents: ${v}`)
  }
  return v
}

const operand = <T>(v: Operand<T> | null): Expr => (v instanceof Term ? v.expr : { kind: 'value', value: whole(v) as Value })

// A term: a field of the state, a value, or what CEL's functions make of
// them.
export class Term<T = Value> {
  readonly expr: Expr
  constructor(expr: Expr) {
    this.expr = expr
  }
  // CEL's `in`: the term is one of the values, never none, which SQL
  // cannot write. It comes first, since a line starting `in` would
  // continue the one before it.
  // Each value is whole, as `eq`'s is.
  in = (list: (T & Exclude<Value, null>)[]): Cond => {
    if (!list.length) {
      throw new Error('a rule tests a term in a list of one value at least')
    }
    return new Cond({ kind: 'in', item: this.expr, list: list.map((v) => whole(v) as Exclude<Value, null>) })
  }
  private compare = (op: Compare, v: Operand<T> | null) => new Cond({ kind: 'compare', op, left: this.expr, right: operand(v) })
  eq = (v: Operand<T> | null): Cond => this.compare('==', v)
  ne = (v: Operand<T> | null): Cond => this.compare('!=', v)
  // An order holds between numbers or days alone: a string's order is
  // SQL's collation, never TypeScript's.
  lt<U extends number | Day>(this: Term<U>, v: Operand<U>): Cond {
    return this.compare('<', v)
  }
  le<U extends number | Day>(this: Term<U>, v: Operand<U>): Cond {
    return this.compare('<=', v)
  }
  gt<U extends number | Day>(this: Term<U>, v: Operand<U>): Cond {
    return this.compare('>', v)
  }
  ge<U extends number | Day>(this: Term<U>, v: Operand<U>): Cond {
    return this.compare('>=', v)
  }
  // CEL's `has()`: the field holds a value.
  exists = (): Cond => new Cond({ kind: 'has', of: this.expr })
  // CEL's `size()` of a string, in characters, never of a number or a
  // day, whose characters SQL and TypeScript would write apart.
  size<U extends string>(this: Term<U>, ...none: [U] extends [Day] ? [never] : []): Term<number> {
    return new Term<number>({ kind: 'size', of: this.expr })
  }
}

// The fields of a list's rows that hold numbers: what `sum` folds.
export type Numeric<R> = { [K in keyof R & string]-?: NonNullable<R[K]> extends number ? K : never }[keyof R & string]

// A list the state declares: what CEL folds over it.
export class List<R> {
  readonly name: string
  constructor(name: string) {
    this.name = name
  }
  count = (): Term<number> => new Term<number>({ kind: 'count', list: this.name })
  sum = (field: Numeric<R>): Term<number> => new Term<number>({ kind: 'sum', list: this.name, field })
}

// The state a rule reads, as the builder hands it: each field a term, each
// list a list.
export type Fields<S> = {
  readonly [K in keyof S & string]: NonNullable<S[K]> extends readonly (infer R)[] ? List<R> : Term<NonNullable<S[K]>>
}

// The proxy a rule's arrow receives: it runs once, when the rule is
// built, to capture the tree, and never while a rule is judged.
const fields = <S>(): Fields<S> =>
  new Proxy({} as Fields<S>, {
    get: (_, name) => {
      if (typeof name !== 'string') {
        throw new Error('a rule reads a state field by its name')
      }
      // A list is read only through count and sum, a value through the
      // rest; both are offered, and the tree names which.
      const term = new Term({ kind: 'field', name })
      const list = new List(name)
      return Object.assign(term, { count: list.count, sum: list.sum })
    },
  })

const ons = (on: string | readonly string[]) => (typeof on === 'string' ? [on] : [...on])

// Builds a rule over the state `S`: `when` is called once, here. Marked
// `sqlOnly`, a rule has no `when`; marked `tsOnly`, no SQL. Either says
// why.
export function rule<S>(def: { on: string | readonly string[]; when: (s: Fields<S>) => Cond; refuse: Refusal; tsOnly?: string }): Rule
export function rule(def: { on: string | readonly string[]; sqlOnly: string; refuse: Refusal }): SqlOnly
export function rule<S>(
  def: { on: string | readonly string[]; refuse: Refusal } & ({ when: (s: Fields<S>) => Cond; tsOnly?: string } | { sqlOnly: string }),
): Declared {
  const why = 'sqlOnly' in def ? def.sqlOnly : def.tsOnly
  if (why !== undefined && !why.trim()) {
    throw new Error('a rule marked sqlOnly or tsOnly says why')
  }
  if ('sqlOnly' in def) {
    return { on: ons(def.on), sqlOnly: def.sqlOnly, refuse: def.refuse }
  }
  const built: Rule = { on: ons(def.on), when: def.when(fields<S>()).expr, refuse: def.refuse }
  return def.tsOnly === undefined ? built : { ...built, tsOnly: def.tsOnly }
}

type Truth = boolean | null

type State = object

const read = (state: State, name: string): unknown => whole((state as Record<string, unknown>)[name] ?? null)

// What an expression comes to over a state.
function value(e: Expr, state: State): unknown {
  switch (e.kind) {
    case 'field':
      return read(state, e.name)
    case 'value':
      return e.value
    case 'size': {
      const v = value(e.of, state)
      return v === null ? null : [...String(v)].length
    }
    case 'count': {
      const l = read(state, e.list)
      return Array.isArray(l) ? l.length : 0
    }
    case 'sum': {
      const l = read(state, e.list)
      // Each partial sum whole too, so none rounds where SQL's would not;
      // a value that is no number is refused, never cast.
      return (Array.isArray(l) ? l : []).reduce((t: number, r) => {
        const v = whole((r as Record<string, unknown>)[e.field] ?? 0)
        if (typeof v !== 'number') {
          throw new Error(`a rule sums numbers alone: ${JSON.stringify(v)}`)
        }
        return whole(t + v) as number
      }, 0)
    }
    default:
      return truth(e, state)
  }
}

// Two values a rule compares are of one type, or one is missing: SQL
// would coerce a string to a number where TypeScript would not.
const like = (a: unknown, b: unknown) => {
  if (a !== null && b !== null && typeof a !== typeof b) {
    throw new Error(`a rule compares like with like: ${JSON.stringify(a)} and ${JSON.stringify(b)}`)
  }
}

// Whether a condition holds over a state: true, false, or unknown (null),
// as SQL's three-valued logic says.
export function truth(e: Expr, state: State): Truth {
  switch (e.kind) {
    case 'compare': {
      const a = value(e.left, state)
      const b = value(e.right, state)
      like(a, b)
      if (e.op === '==' || e.op === '!=') {
        return (a === b) === (e.op === '==')
      }
      if (a === null || b === null) {
        return null
      }
      // An order holds between numbers or days alone, as the builder's
      // types say; a state that holds another is refused.
      for (const v of [a, b]) {
        if (typeof v !== 'number' && !(typeof v === 'string' && isIso(v))) {
          throw new Error(`a rule orders numbers and days alone: ${JSON.stringify(v)}`)
        }
      }
      const [x, y] = [a as string | number, b as string | number]
      return e.op === '<' ? x < y : e.op === '<=' ? x <= y : e.op === '>' ? x > y : x >= y
    }
    case 'in': {
      const v = value(e.item, state)
      e.list.forEach((x) => like(v, x))
      return v === null ? null : e.list.includes(v as Exclude<Value, null>)
    }
    case 'has':
      return value(e.of, state) !== null
    case 'and': {
      const [a, b] = [truth(e.left, state), truth(e.right, state)]
      return a === false || b === false ? false : a === null || b === null ? null : true
    }
    case 'or': {
      const [a, b] = [truth(e.left, state), truth(e.right, state)]
      return a === true || b === true ? true : a === null || b === null ? null : false
    }
    case 'not': {
      const a = truth(e.of, state)
      return a === null ? null : !a
    }
    default: {
      const v = value(e, state)
      return v === null ? null : Boolean(v)
    }
  }
}

// The first of the rules judging `op` that refuses over `state`, in their
// order, or null when the write stands: a rule refuses when its condition
// is false, never when it is unknown. A rule marked `sqlOnly` has no
// condition here and is passed over: the notary enforces it.
export function decide(rules: readonly Declared[], op: string, state: State): Rule | null {
  return rules.find((r): r is Rule => !isSqlOnly(r) && r.on.includes(op) && truth(r.when, state) === false) ?? null
}

// What a rule refuses in, the same words the notary says (architecture/record-changes.md,
// "The builder, built"): its reason and its fix, `<reason>. <fix>`, each
// `{field}` in them the value `state` holds there, as text, a day as
// `YYYY-MM-DD`, and `none` where it is missing.
export function said(rule: Declared, state: State): string {
  const { reason, fix } = words(rule, state)
  return `${reason}. ${fix}`
}

// A rule's reason and its fix apart, each filled from `state` as `said`
// fills them, for a refusal that carries them apart.
export function words(rule: Declared, state: State): { reason: string; fix: string } {
  const fill = (s: string) =>
    s.replace(/\{(\w+)\}/g, (_, f: string) => {
      const v = (state as Record<string, unknown>)[f]
      return v === null || v === undefined ? 'none' : String(v)
    })
  return { reason: fill(rule.refuse.reason), fix: fill(rule.refuse.fix) }
}
