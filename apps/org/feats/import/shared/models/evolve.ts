import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Line, Run } from './run.ts'

// An import's state evolved from its domain events (architecture/record-changes.md,
// "Domain events over time"): a run recorded under the id its entry
// names, of its kind and its file's name, by the entry's actor on its
// day, with its counts and each of its lines as the entry keeps them. A
// run never changes after. Its body, which a body's save folds apart, and
// its circle, which no entry names and the fold leaves to its default,
// its evolve leaves out. The folds stay the authority: its test holds a
// log folded by them and replayed by this evolve equal, run by run, as
// every e2e scenario folded holds its log (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it: `v` the version of each
// domain event its op makes, as the notary stamped it when it was
// appended (`$v`).
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
  v: Readonly<Record<string, number>>
}

// A run as evolve makes it from the log: as `import.run` holds it, but
// its body and its circle.
export type Evolved = Run

// Import's one domain event, an entry of `import:run:record` read as its
// fold reads it: the run it names, recorded by its actor on its day.
export type Event = { type: 'recorded'; n: number; run: Evolved }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { recorded: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`import: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// A value the fold writes to a column that takes no null, as its text.
const named = (v: unknown, n: number, what: string): string => {
  if (v === null || v === undefined) {
    throw new Error(`import: entry ${n} names no ${what} of its run`)
  }
  return String(v)
}

// Whether a run was dry, as the fold casts it: true or false.
const truth = (v: unknown, n: number): boolean => {
  if (typeof v !== 'boolean') {
    throw new Error(`import: entry ${n} records a run dry as ${JSON.stringify(v)}, not as true or false`)
  }
  return v
}

// A JSON value as the founding carries it, as its text, or as the entry
// keeps it.
const json = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : (v ?? null))

// A count as the fold casts it, an integer.
const count = (v: unknown, n: number, what: string): number => {
  const c = typeof v === 'string' ? Number(v) : v
  if (typeof c !== 'number' || !Number.isInteger(c)) {
    throw new Error(`import: entry ${n} counts ${JSON.stringify(v)} ${what}, not a whole number`)
  }
  return c
}

// The domain event an entry of the log is, or null for one that changes
// no run: a body's save, or another feat's.
export function event(entry: Entry): Event | null {
  if (entry.op !== 'import:run:record') {
    return null
  }
  const p = entry.payload
  return {
    type: 'recorded',
    n: entry.n,
    run: {
      id: named(p.run, entry.n, 'run'),
      kind: named(p.kind, entry.n, 'kind'),
      name: named(p.name, entry.n, 'name'),
      actor: entry.actor,
      day: entry.date,
      dry: truth(p.dry, entry.n),
      settled: count(p.settled, entry.n, 'settled'),
      refused: count(p.refused, entry.n, 'refused'),
      lines: p.lines as Line[],
    },
  }
}

// A run as `import.run`'s checks hold it: a kind in lower-case letters, a
// file's name, counts of none or more adding up to its lines; refused
// otherwise, as they refuse it.
function held(r: Evolved, n: number): Evolved {
  if (!/^[a-z]+$/.test(r.kind)) {
    throw new Error(`import: entry ${n} records ${r.id} of the kind ${JSON.stringify(r.kind)}, not lower-case letters`)
  }
  if (r.name === '') {
    throw new Error(`import: entry ${n} records ${r.id} of a file with no name`)
  }
  if (!Array.isArray(r.lines)) {
    throw new Error(`import: entry ${n} records ${r.id} with lines ${JSON.stringify(r.lines)}, not a list`)
  }
  if (r.settled < 0 || r.refused < 0 || r.settled + r.refused !== r.lines.length) {
    throw new Error(`import: entry ${n} records ${r.id} with ${r.settled} settled and ${r.refused} refused of ${r.lines.length} lines`)
  }
  return r
}

// The run after an event, from the one before it: a record from none,
// as its entry names it; a run there already refused, as its key
// refuses it.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (s) {
    throw new Error(`import: entry ${e.n} records ${e.run.id}, which is already there`)
  }
  return held(e.run, e.n)
}

// The runs the log's founding, its first entry, carries, as evolve holds
// them, each as `import.run` held it but its body and circle, its lines
// carried as their text; none for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'import.run')?.rows ?? []).map((r) => ({
    id: String(r.id),
    kind: String(r.kind),
    name: String(r.name),
    actor: String(r.actor),
    day: String(r.day),
    dry: r.dry === true,
    settled: count(r.settled, entry.n, 'settled'),
    refused: count(r.refused, entry.n, 'refused'),
    lines: json(r.lines) as Line[],
  }))
}

// The runs a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved. No erasure takes from a run,
// which keeps no personal value: what a line is names a record by its
// id, address or title, never a person's name.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.run.id, evolve(state.get(e.run.id) ?? null, e))
    }
  }
  return state
}
