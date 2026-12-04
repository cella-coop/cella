import { rule, Term, type Rule } from './rule.ts'

// The lifecycle generator (architecture.md, "Lifecycles"): a record's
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
export interface Move<V extends string = string> {
  from: readonly V[]
  to: V
  stamp?: string
}

export interface Lifecycle<V extends string = string, T extends readonly Status<V>[] = readonly Status<V>[]> {
  // `<table>.<column>` in the slice's own schema.
  column: string
  states: T
  // Each move by the id of the command that makes it.
  moves: Readonly<Record<string, Move<V>>>
  // The rules over the record before the write: it is in a status the
  // command moves from. Decide previews by them.
  before: Rule[]
  // The rule a move implies over the record as the write leaves it, read
  // with the write's day as `today`: it is in the status the command
  // moves to, and its stamp is that day.
  after<S>(op: string): Rule
  // The evolve step: the record in the status `op` moves it to, its
  // stamp the day; refused where it is in none `op` moves from.
  step<R extends object>(record: R, op: string, day: string): R
  // Whether a move leads from one status to the other.
  allows(from: string, to: string): boolean
}

const an = (word: string) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`)

const verbOf = (op: string) => op.split(':').at(-1) ?? op

// The record's field the status is, its column's name.
export const fieldOf = (l: Pick<Lifecycle, 'column'>): string => l.column.split('.').at(-1) ?? l.column

export function lifecycle<const T extends readonly Status[]>(def: {
  column: string
  states: T
  moves: Readonly<Record<string, Move<T[number]['value']>>>
}): Lifecycle<T[number]['value'], T> {
  const [table, field] = def.column.split('.')
  if (!table || !field || def.column.split('.').length !== 2) {
    throw new Error(`a lifecycle's column is <table>.<column>: ${def.column}`)
  }
  const values: string[] = def.states.map((s) => s.value)
  if (new Set(values).size !== values.length) {
    throw new Error(`${def.column} declares a status twice`)
  }
  for (const [op, m] of Object.entries(def.moves)) {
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
  const move = (op: string): Move => {
    const m = def.moves[op]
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
  const status = (s: object) => (s as Record<string, Term<string>>)[field]
  const before = Object.entries(def.moves).map(([op, m]) =>
    rule<Record<string, string>>({
      on: op,
      when: (s) => status(s).in([...m.from]),
      refuse: { reason: `the ${table} is not ${m.from.join(' or ')}`, fix: fix(op) },
    }),
  )
  return {
    column: def.column,
    states: def.states,
    moves: def.moves,
    before,
    after<S>(op: string): Rule {
      const m = move(op)
      const fields = (s: object) => s as Record<string, Term<string>>
      return rule<S>({
        on: op,
        when: (s) => {
          const left = status(s).eq(m.to)
          return m.stamp ? left.and(fields(s)[m.stamp].eq(fields(s).today)) : left
        },
        refuse: { reason: `the write did not ${verbOf(op)} the ${table}${m.stamp ? ' on its day' : ''}`, fix: fix(op) },
      })
    },
    step<R extends object>(record: R, op: string, day: string): R {
      const m = move(op)
      const at = (record as Record<string, unknown>)[field]
      if (!m.from.includes(at as string)) {
        throw new Error(`${op}: the ${table} is ${String(at)}, not ${m.from.join(' or ')}`)
      }
      return { ...record, [field]: m.to, ...(m.stamp ? { [m.stamp]: day } : {}) }
    },
    allows: (from, to) => Object.values(def.moves).some((m) => m.to === to && m.from.includes(from)),
  }
}
