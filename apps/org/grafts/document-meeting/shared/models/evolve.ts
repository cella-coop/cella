import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Document-meeting's state evolved from its own domain events
// (architecture.md, "One command"): each meeting's minutes, the document
// they are kept in, by the meeting a minute's entry names and the
// document the creation it carries starts, read by document-meeting's own
// payload keys, `meeting` and `created`; a minute carrying no creation,
// as each after the first does, keeps nothing. The minutes' circle, which
// no entry names, it leaves out. The fold stays the authority: its test
// holds a log folded by it and replayed by this evolve equal, row for
// row, as every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A meeting's minutes as evolve makes them: the meeting and the document
// they are kept in.
export interface Kept {
  meeting: string
  document: string
}

// Document-meeting's domain event: a meeting's minutes kept in the
// document its first minute starts.
export type Event = { type: 'kept'; n: number; meeting: string; document: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { kept: 1 } as const satisfies Versions<Event>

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
    throw new Error(`document-meeting: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's,
// and for a minute that carries no creation.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  const created = p.created as { document?: unknown } | null | undefined
  return op === 'meeting:meeting:minute' && created ? { type: 'kept', n, meeting: String(p.meeting), document: String(created.document) } : null
}

// The state after an event, from the one before it, as its fold writes
// it: the meeting's minutes kept in the event's document; a second set
// for one meeting, or a document minuting two, refused, as the table's
// keys refuse them.
export function evolve(before: Map<string, Kept>, e: Event): Map<string, Kept> {
  if (before.has(e.meeting)) {
    throw new Error(`document-meeting: entry ${e.n} keeps the minutes of ${e.meeting} in ${e.document}, which keeps them in ${before.get(e.meeting)!.document} already`)
  }
  const other = [...before.values()].find((k) => k.document === e.document)
  if (other) {
    throw new Error(`document-meeting: entry ${e.n} keeps the minutes of ${e.meeting} in ${e.document}, which minutes ${other.meeting}`)
  }
  const s = new Map(before)
  s.set(e.meeting, { meeting: e.meeting, document: e.document })
  return s
}

// The minutes the log's founding, its first entry, carries, by meeting;
// none for any other entry.
export function carried(entry: Entry): Map<string, Kept> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'document_meeting.minutes')?.rows ?? []
  return new Map(rows.map((r) => [String(r.meeting), { meeting: String(r.meeting), document: String(r.document) }]))
}

// The minutes a log's settled entries make, in order: from the minutes
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Kept> {
  let state = new Map<string, Kept>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
