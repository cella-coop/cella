// The rule builder: a rule is data, an expression tree a feat declares
// once in its models' `rules.ts` (architecture.md, "Rules, enforced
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

export type Value = string | number | boolean | null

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
// hold, as a tree, and what it says when it does not.
export interface Rule {
  on: readonly string[]
  when: Expr
  refuse: Refusal
}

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
  in = (list: (T & Exclude<Value, null>)[]): Cond => {
    if (!list.length) {
      throw new Error('a rule tests a term in a list of one value at least')
    }
    return new Cond({ kind: 'in', item: this.expr, list: [...list] })
  }
  private compare = (op: Compare, v: Operand<T> | null) => new Cond({ kind: 'compare', op, left: this.expr, right: operand(v) })
  eq = (v: Operand<T> | null): Cond => this.compare('==', v)
  ne = (v: Operand<T> | null): Cond => this.compare('!=', v)
  lt = (v: Operand<T>): Cond => this.compare('<', v)
  le = (v: Operand<T>): Cond => this.compare('<=', v)
  gt = (v: Operand<T>): Cond => this.compare('>', v)
  ge = (v: Operand<T>): Cond => this.compare('>=', v)
  // CEL's `has()`: the field holds a value.
  exists = (): Cond => new Cond({ kind: 'has', of: this.expr })
  // CEL's `size()` of a string, in characters.
  size = (): Term<number> => new Term<number>({ kind: 'size', of: this.expr })
}

// A list the state declares: what CEL folds over it.
export class List<R> {
  readonly name: string
  constructor(name: string) {
    this.name = name
  }
  count = (): Term<number> => new Term<number>({ kind: 'count', list: this.name })
  sum = (field: keyof R & string): Term<number> => new Term<number>({ kind: 'sum', list: this.name, field })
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

// Builds a rule over the state `S`: `when` is called once, here.
export function rule<S>(def: { on: string | readonly string[]; when: (s: Fields<S>) => Cond; refuse: Refusal }): Rule {
  return { on: typeof def.on === 'string' ? [def.on] : [...def.on], when: def.when(fields<S>()).expr, refuse: def.refuse }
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
      // Each partial sum whole too, so none rounds where SQL's would not.
      return (Array.isArray(l) ? l : []).reduce((t: number, r) => whole(t + Number(whole((r as Record<string, unknown>)[e.field] ?? 0))) as number, 0)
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
// is false, never when it is unknown.
export function decide(rules: readonly Rule[], op: string, state: State): Rule | null {
  return rules.find((r) => r.on.includes(op) && truth(r.when, state) === false) ?? null
}
