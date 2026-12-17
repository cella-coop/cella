import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Meeting-motion's state evolved from its own domain events
// (architecture.md, "One command"): each agenda item that tables a
// motion, by the item, the meeting and the motion an add's entry names,
// read by meeting-motion's own payload key, `motion`, and the item and
// meeting the meeting feat's add names; an add naming no motion tables
// nothing. A tabling's circle, its meeting's, which its trigger sets,
// it leaves out. The fold stays the authority: its test holds a log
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

// An item that tables a motion as evolve makes it: as
// `meeting_motion.tabled` holds it but its circle.
export interface Tabling {
  item: number
  meeting: string
  motion: string
}

// Meeting-motion's domain event: an item added to a meeting's agenda
// tabling a motion.
export type Event = { type: 'tabled'; n: number; item: number; meeting: string; motion: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { tabled: 1 } as const satisfies Versions<Event>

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
    throw new Error(`meeting-motion: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's,
// and for an add that names no motion.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  return op === 'meeting:item:add' && p.motion !== null && p.motion !== undefined
    ? { type: 'tabled', n, item: Number(p.item), meeting: String(p.meeting), motion: String(p.motion) }
    : null
}

// The state after an event, from the one before it, as its fold writes
// it: the item tabling the motion at its meeting; an item tabling a
// second, refused, as the table's key refuses it.
export function evolve(before: Map<number, Tabling>, e: Event): Map<number, Tabling> {
  if (before.has(e.item)) {
    throw new Error(`meeting-motion: entry ${e.n} has item ${e.item} of ${e.meeting} table ${e.motion}, which tables ${before.get(e.item)!.motion} already`)
  }
  const s = new Map(before)
  s.set(e.item, { item: e.item, meeting: e.meeting, motion: e.motion })
  return s
}

// The tablings the log's founding, its first entry, carries, by item;
// none for any other entry.
export function carried(entry: Entry): Map<number, Tabling> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'meeting_motion.tabled')?.rows ?? []
  return new Map(rows.map((r) => [Number(r.item), { item: Number(r.item), meeting: String(r.meeting), motion: String(r.motion) }]))
}

// The tablings a log's settled entries make, in order: from the tablings
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<number, Tabling> {
  let state = new Map<number, Tabling>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
