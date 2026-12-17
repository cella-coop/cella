import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Marked, Read } from './reading.ts'

// Document-membership's state evolved from its own domain events
// (architecture.md, "One command"): each member's reading of a version,
// by the version and the member its entry names, read by
// document-membership's own payload keys, `version` and `member`, on the
// entry's day, a member's first reading of a version keeping its day. A
// reading's circle, which no entry names, it leaves out. The fold stays
// the authority: its test holds a log folded by it and replayed by this
// evolve equal, row for row, as every e2e scenario folded holds its log
// (`_e2e/fold.ts`).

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

// Document-membership's domain event: a version marked read by a member,
// on the entry's day.
export type Event = { type: 'read'; n: number; version: string; member: string; date: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { read: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// A reading's key: the version and the member.
export const reading = (r: Read) => `${r.version}/${r.member}`

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`document-membership: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const { n, op, date, payload: p } = entry
  return op === 'document-membership:version:read' ? { type: 'read', n, version: String(p.version), member: String(p.member), date } : null
}

// The state after an event, from the one before it, as its fold writes
// it: the member's reading of the version on the event's day, one marked
// already keeping its first day; a fresh state, the one before it
// unchanged.
export function evolve(before: Map<string, Marked>, e: Event): Map<string, Marked> {
  const key = reading(e)
  if (before.has(key)) {
    return before
  }
  const s = new Map(before)
  s.set(key, { version: e.version, member: e.member, read: e.date })
  return s
}

// The readings the log's founding, its first entry, carries, by version
// and member; none for any other entry.
export function carried(entry: Entry): Map<string, Marked> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'document_membership.reading')?.rows ?? []
  return new Map(rows.map((r) => {
    const x = { version: String(r.version), member: String(r.member), read: String(r.read).slice(0, 10) }
    return [reading(x), x]
  }))
}

// The readings a log's settled entries make, in order: from the readings
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Marked> {
  let state = new Map<string, Marked>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
