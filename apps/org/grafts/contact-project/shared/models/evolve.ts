import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Contact-project's state evolved from its own domain events
// (architecture.md, "One command"): the contact each project is for, by
// the project its entry names, read by contact-project's own payload
// keys, `project` and `contact`, the last link of a project winning. The
// project is the project feat's evolve's to make and the contact
// contact's; this evolve makes only the commission. A commission's
// circle, which no entry names, it leaves out. The fold stays the
// authority: its test holds a log folded by it and replayed by this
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

// A commission as evolve holds it: the project and the contact it is
// for.
export interface Commission {
  project: string
  contact: string
}

// Contact-project's domain event: a project linked to the contact it is
// for, or moved to it.
export type Event = { type: 'commissioned'; n: number; project: string; contact: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { commissioned: 1 } as const satisfies Versions<Event>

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
    throw new Error(`contact-project: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'contact-project:project:link') {
    return null
  }
  return { type: 'commissioned', n, project: String(p.project), contact: String(p.contact) }
}

// The state after an event, from the one before it, as its fold writes
// it: the project for the contact it names, moving it from any it was
// for; a fresh state, the one before it unchanged.
export function evolve(before: Map<string, Commission>, e: Event): Map<string, Commission> {
  const s = new Map(before)
  s.set(e.project, { project: e.project, contact: e.contact })
  return s
}

// The commissions the log's founding, its first entry, carries, by
// project; none for any other entry.
export function carried(entry: Entry): Map<string, Commission> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'contact_project.commission')?.rows ?? []
  return new Map(rows.map((r) => [String(r.project), { project: String(r.project), contact: String(r.contact) }]))
}

// The commissions a log's settled entries make, in order: from the
// commissions its founding carried, each event upcast from the version
// its entry was written at to the latest and evolved on the state before
// it.
export function replay(entries: Iterable<Entry>): Map<string, Commission> {
  let state = new Map<string, Commission>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
