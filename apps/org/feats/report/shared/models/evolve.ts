import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// A report's state evolved from its domain events (architecture/record-changes.md,
// "Domain events over time"): a member's own report saved under the id
// its entry names, its title, caption and definition as the entry keeps
// them, by the entry's actor on its day, or saved again over their own;
// another's keeps its row, as the fold keeps it. Its body, which a body's
// save folds apart, and its circle, which no entry names and the fold
// leaves to its default, its evolve leaves out; the reports the feat
// draws itself and the thresholds are its migration's and its seed's,
// which no entry writes. The folds stay the authority: its test holds a
// log folded by them and replayed by this evolve equal, report by report,
// as every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A report as evolve makes it from the log: as `report.report` holds it,
// but its body and its circle. Its definition is the JSON its entry
// keeps.
export interface Evolved {
  id: string
  title: string
  caption: string
  definition: unknown
  owner: string
  saved: string
}

// Report's one domain event, an entry of `report:report:save` read as
// its fold reads it: the report it names, saved by its actor on its day.
export type Event = { type: 'saved'; n: number; report: Evolved }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { saved: 1 } as const satisfies Versions<Event>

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
    throw new Error(`report: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// A value as `->>` reads it from the entry: a string as it is, any other
// value as its text, none as none.
const text = (v: unknown): string | null => (v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v))

// The domain event an entry of the log is, or null for one that changes
// no report: a body's save, or another feat's.
export function event(entry: Entry): Event | null {
  if (entry.op !== 'report:report:save') {
    return null
  }
  const p = entry.payload
  const id = text(p.report)
  const title = text(p.title)
  if (id === null) {
    throw new Error(`report: entry ${entry.n} names no report`)
  }
  if (title === null) {
    throw new Error(`report: entry ${entry.n} saves ${id} with no title`)
  }
  if (p.definition === undefined) {
    throw new Error(`report: entry ${entry.n} saves ${id} with no definition`)
  }
  return {
    type: 'saved',
    n: entry.n,
    report: { id, title, caption: text(p.caption) ?? '', definition: p.definition, owner: entry.actor, saved: entry.date },
  }
}

// What `report.report`'s checks hold of a report: an id of lower-case
// letters, digits and hyphens, and a title. Each says how a fold refuses
// an entry breaking it and how a save refuses a write that would.
const holds: { broken: (r: Evolved) => boolean; folded: (r: Evolved, n: number) => string; refused: (r: Evolved) => string }[] = [
  {
    broken: (r) => !/^[a-z0-9][a-z0-9-]*$/.test(r.id),
    folded: (r, n) => `report: entry ${n} saves a report under ${JSON.stringify(r.id)}, not lower-case letters, digits and hyphens`,
    refused: (r) => `${JSON.stringify(r.id)} is no report's id: name it in lower-case letters, digits and hyphens`,
  },
  {
    broken: (r) => r.title === '',
    folded: (r, n) => `report: entry ${n} saves ${r.id} with an empty title`,
    refused: (r) => `${r.id} has an empty title: give it a title`,
  },
]

// Why a write leaving a report so would be refused, or null where it
// holds: what the save refuses before it writes.
export function breaks(r: Evolved): string | null {
  return holds.find((h) => h.broken(r))?.refused(r) ?? null
}

// The report after an event, from the one before it: a save from none,
// as its entry keeps it; saved again over the actor's own, its title,
// caption, definition and day the entry's; another's as it was, since
// the fold never saves over it. A save naming a report under an id or
// with a title `report.report`'s checks refuse is refused, as they
// refuse it, whoever's it is.
export function evolve(s: Evolved | null, e: Event): Evolved {
  const broken = holds.find((h) => h.broken(e.report))
  if (broken) {
    throw new Error(broken.folded(e.report, e.n))
  }
  return step(s, e)
}

// The report after an event, as `evolve` makes it but unjudged by what
// `report.report` holds, which the save judges (`breaks`) before it
// writes.
export function step(s: Evolved | null, e: Event): Evolved {
  const r = e.report
  if (!s) {
    return r
  }
  if (s.owner !== r.owner) {
    return s
  }
  return { ...s, title: r.title, caption: r.caption, definition: r.definition, saved: r.saved }
}

// The reports the log's founding, its first entry, carries, as evolve
// holds them, each as `report.report` held it but its body and circle,
// its definition carried as its text; none for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'report.report')?.rows ?? []).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    caption: String(r.caption ?? ''),
    definition: typeof r.definition === 'string' ? JSON.parse(r.definition) : (r.definition ?? null),
    owner: String(r.owner),
    saved: String(r.saved),
  }))
}

// The reports a log's settled entries make, in order: from the rows its
// founding carried, each save upcast from the version its entry was
// written at to the latest and evolved. No erasure takes from a report,
// which keeps no personal value.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.report.id, evolve(state.get(e.report.id) ?? null, e))
    }
  }
  return state
}
