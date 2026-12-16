import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Project-timesheet's state evolved from its own domain events
// (architecture.md, "One command"): the project each logged entry's time
// is booked to, read by project-timesheet's own payload keys, `entry` and
// `project`, from the part of the timesheet feat's log its fold reads. The
// entry is the timesheet feat's evolve's to make, from the same log; this
// evolve makes only the booking, and a log naming no project, the coop's
// own time, books nothing. A booking's circle, which no entry names, it
// leaves out; so too the rates, which no action writes, the founding
// alone carrying them. The fold stays the authority: its test holds a log
// folded by it and replayed by this evolve equal, row for row, as every
// e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A booking as evolve holds it: the time entry, by its id, and the
// project its time is for.
export interface Booking {
  entry: string
  project: string
}

// Project-timesheet's domain event: an entry booked to a project as it was
// logged.
export type Event = { type: 'booked'; n: number; entry: string; project: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { booked: 1 } as const satisfies Versions<Event>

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
    throw new Error(`project-timesheet: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for one that books no
// time: another slice's, or a log naming no project, as its fold reads it
// (`project_timesheet.fold_log`).
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'timesheet:entry:log' || p.project === null || p.project === undefined) {
    return null
  }
  return { type: 'booked', n, entry: String(p.entry), project: String(p.project) }
}

// The state after an event, from the one before it, as its fold writes
// it: the entry booked to the project it names; a fresh state, the one
// before it unchanged. An entry is booked once, as it is logged: one
// booked already is refused, as the booking's key refuses it.
export function evolve(before: Map<string, Booking>, e: Event): Map<string, Booking> {
  const had = before.get(e.entry)
  if (had) {
    throw new Error(`project-timesheet: entry ${e.n} books entry ${e.entry} to ${e.project}, which is booked to ${had.project} already`)
  }
  const s = new Map(before)
  s.set(e.entry, { entry: e.entry, project: e.project })
  return s
}

// The bookings the log's founding, its first entry, carries, by entry;
// none for any other entry.
export function carried(entry: Entry): Map<string, Booking> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'project_timesheet.booking')?.rows ?? []
  return new Map(rows.map((r) => [String(r.entry), { entry: String(r.entry), project: String(r.project) }]))
}

// The bookings a log's settled entries make, in order: from the bookings
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Booking> {
  let state = new Map<string, Booking>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
