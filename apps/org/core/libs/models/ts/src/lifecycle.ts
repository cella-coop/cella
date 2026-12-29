import { rule, Term, type Rule } from './rule.ts'

// The lifecycle generator (architecture/record-changes.md, "Lifecycles"): a record's
// statuses, declared once with the moves between them, give the rules a
// move implies, the evolve step that sets the status, and, by core db's
// driver, the SQL that holds them. A lifecycle is the kit's too: its
// column and states are what the board and the pills draw.

// A status: its value, as its column's CHECK lists it, and how the kit
// draws it.
export interface Status<V extends string = string> {
  value: V
  category: string
  tone?: string
  label?: string
}

// A move: the statuses a command moves the record from, the one it moves
// it to, and the field it sets to the write's day, where it keeps one.
export interface Move<V extends string = string, K extends string = string> {
  from: readonly V[]
  to: V
  stamp?: K
}

// A lifecycle's moves, each by the id of the command that makes it.
export type Moves<V extends string = string> = Readonly<Record<string, Move<V>>>

// The field a move stamps with the write's day, or never.
export type StampOf<M> = M extends { stamp: infer K extends string } ? K : never

// The record's field the status is, from its column, `<table>.<column>`.
export type FieldOf<C extends string> = C extends `${string}.${infer F}` ? F : string

type Flat<T> = { [K in keyof T]: T[K] }

// What the evolve step makes of a record `R` by the move `M` on the day
// `D`: its status the one the move leads to, its stamp the day, the rest
// of it as it was.
export type Stepped<R, F extends string, M, D extends string> = Flat<
  Omit<R, F | StampOf<M>> & { [K in F]: M extends { to: infer T } ? T : never } & { [K in StampOf<M>]: D }
>

// What the evolve step makes of a record `R` by one of the moves `O` of
// `M`: by each move apart, so a step by one of two moves is either
// record, never one stamped by a move that stamps nothing.
export type StepOf<R, F extends string, M, O, D extends string> = O extends keyof M ? Stepped<R, F, M[O], D> : never

// What a record holds for the evolve step to move it by `M`: its status,
// one of `V`, and the field the move stamps, where it keeps one.
export type Steppable<F extends string, V extends string, M> = { [K in F]: V } & { [K in StampOf<M>]: string | null }

// The moves whose rule over the record as the write leaves it a state
// `S` can read: one stamping no field, or one stamping a field `S` holds
// of the type of its `today`, the write's day.
export type Readable<M, S> = {
  [O in keyof M & string]: [StampOf<M[O]>] extends [never]
    ? O
    : StampOf<M[O]> extends keyof S
      ? 'today' extends keyof S
        ? NonNullable<S[StampOf<M[O]>]> extends NonNullable<S['today' & keyof S]>
          ? O
          : never
        : never
      : never
}[keyof M & string]

// What a lifecycle declares, as its SQL and its conformance read it.
export interface Declaration<V extends string = string> {
  // `<table>.<column>` in the slice's own schema.
  column: string
  states: readonly Status<V>[]
  // Each move by the id of the command that makes it.
  moves: Moves<V>
  // The statuses whose record is edited in place: an update leaving it
  // in one is declared, and no move.
  editable: readonly V[]
  // The rules over the record before the write: it is in a status the
  // command moves from. Decide previews by them.
  before: Rule[]
  // Whether a move leads from one status to the other.
  allows(from: string, to: string): boolean
}

export interface Lifecycle<
  V extends string = string,
  T extends readonly Status<V>[] = readonly Status<V>[],
  M extends Moves<V> = Moves<V>,
  F extends string = string,
> extends Declaration<V> {
  states: T
  moves: M
  // The rule a move implies over the state `S` as the write leaves the
  // record, read with the write's day as `today`: it is in the status the
  // command moves to, and its stamp is that day. `S` holds the status,
  // and, for a move that stamps one, that field and `today`.
  after<S extends { [K in F]: V | null }>(op: Readable<M, S>): Rule
  // The evolve step: the record in the status `op` moves it to, its
  // stamp the day, the rest of it as it was; refused where it is in none
  // `op` moves from.
  step<O extends keyof M & string, R extends Steppable<F, V, M[O]>, D extends string>(record: R, op: O, day: D): StepOf<R, F, M, O, D>
}

const an = (word: string) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`)

const verbOf = (op: string) => op.split(':').at(-1) ?? op

// The record's field the status is, its column's name.
export const fieldOf = (l: Pick<Declaration, 'column'>): string => l.column.split('.').at(-1) ?? l.column

// A lifecycle declares one status at least, and one move at least: a
// status no command moves is a column's CHECK, no lifecycle.
export function lifecycle<
  const C extends string,
  const T extends readonly [Status, ...Status[]],
  const M extends Moves<T[number]['value']>,
>(def: { column: C; states: T; moves: M; editable?: readonly T[number]['value'][] }): Lifecycle<T[number]['value'], T, M, FieldOf<C>> {
  type V = T[number]['value']
  type F = FieldOf<C>
  const [table, field] = def.column.split('.')
  if (!table || !field || def.column.split('.').length !== 2) {
    throw new Error(`a lifecycle's column is <table>.<column>: ${def.column}`)
  }
  const values: string[] = def.states.map((s) => s.value)
  if (!values.length) {
    throw new Error(`${def.column} declares no status`)
  }
  if (new Set(values).size !== values.length) {
    throw new Error(`${def.column} declares a status twice`)
  }
  const moves: Moves = def.moves
  if (!Object.keys(moves).length) {
    throw new Error(`${def.column} declares no move; a status no command moves is a CHECK, no lifecycle`)
  }
  for (const [op, m] of Object.entries(moves)) {
    if (op.split(':').length !== 3) {
      throw new Error(`a move is by a command's id, <feat>:<entity>:<verb>: ${op}`)
    }
    if (!m.from.length) {
      throw new Error(`${op} moves ${table} from no status; the command that makes it is no move`)
    }
    for (const v of [...m.from, m.to]) {
      if (!values.includes(v)) {
        throw new Error(`${op} moves ${table} by ${v}, which ${def.column} does not declare`)
      }
    }
  }
  const editable: readonly V[] = def.editable ?? []
  for (const v of editable) {
    if (!values.includes(v)) {
      throw new Error(`${def.column} edits ${v} in place, which it does not declare`)
    }
  }
  const move = (op: string): Move => {
    const m = moves[op]
    if (!m) {
      throw new Error(`${op} is no move of ${def.column}`)
    }
    return m
  }
  // What lets a move stand, as a refusal's fix: "Approve a recorded bill."
  const fix = (op: string) => {
    const verb = verbOf(op)
    return `${verb[0].toUpperCase()}${verb.slice(1)} ${an(move(op).from.join(' or '))} ${table}.`
  }
  // The builder hands a rule each field the state holds as a term; the
  // types of `after` and `step` hold the state and the record to them.
  const fields = (s: object) => s as Record<string, Term<string>>
  const before = Object.entries(moves).map(([op, m]) =>
    rule<Record<string, string>>({
      on: op,
      when: (s) => fields(s)[field].in([...m.from]),
      refuse: { reason: `the ${table} is not ${m.from.join(' or ')}`, fix: fix(op) },
    }),
  )
  return {
    column: def.column,
    states: def.states,
    moves: def.moves,
    editable,
    before,
    after(op: string): Rule {
      const m = move(op)
      return rule<Record<string, string>>({
        on: op,
        when: (s) => {
          const left = fields(s)[field].eq(m.to)
          return m.stamp ? left.and(fields(s)[m.stamp].eq(fields(s).today)) : left
        },
        refuse: { reason: `the write did not ${verbOf(op)} the ${table}${m.stamp ? ' on its day' : ''}`, fix: fix(op) },
      })
    },
    step<O extends keyof M & string, R extends Steppable<F, V, M[O]>, D extends string>(record: R, op: O, day: D) {
      const m = move(op)
      const at: unknown = (record as Record<string, unknown>)[field]
      if (!m.from.includes(at as string)) {
        throw new Error(`${op}: the ${table} is ${String(at)}, not ${m.from.join(' or ')}`)
      }
      return { ...record, [field]: m.to, ...(m.stamp ? { [m.stamp]: day } : {}) } as unknown as StepOf<R, F, M, O, D>
    },
    allows: (from, to) => Object.values(moves).some((m) => m.to === to && m.from.includes(from)),
  }
}
