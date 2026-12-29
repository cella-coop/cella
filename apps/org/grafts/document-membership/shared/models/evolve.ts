import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Marked, Read, Texts } from './reading.ts'

// Document-membership's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): each member's reading of a version,
// by the version and the member its entry names, read by
// document-membership's own payload keys, `version` and `member`, on the
// entry's day, a member's first reading of a version keeping its day. The
// fold stays the authority: its test holds a log folded by it and
// replayed by this evolve equal, row for row, as every e2e scenario
// folded holds its log (`_e2e/fold.ts`).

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

// Each domain event's version, frozen once written (architecture/record-changes.md,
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

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

// What a write of document-membership's texts on a member's page would
// leave them, as the page shows at once while the write is under way
// (immediate intent): Mark read, the entry its command would log for the
// version its form names, `by.fields.version`, by `actor` on `day`, read
// as `event` reads it and evolved on the member's reading shown, the same
// evolve replay equality holds equal to the fold: the text read on the
// day, one read already keeping its first day. The texts name no member,
// so the reading is evolved by a key of its own. Null for a version the
// texts do not hold, and for any other write. Whether the actor may mark
// it, their own reading, is its rules' and its guard's, which still
// decide.
export function intended(action: string, t: Texts, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Texts | null {
  const version = one(by.fields.version)
  const text = t.texts.find((x) => x.version === version)
  if (action !== 'read' || !text) {
    return null
  }
  const key = reading({ version, member: '' })
  const shown = new Map<string, Marked>(text.read ? [[key, { version, member: '', read: text.read }]] : [])
  const e = event({ n: 0, op: 'document-membership:version:read', actor: by.actor, date: by.day, payload: { version, member: '' }, v: versions })!
  const next = evolve(shown, e).get(key)
  return next ? { ...t, texts: t.texts.map((x) => (x.version === version ? { ...x, read: next.read } : x)) } : null
}
