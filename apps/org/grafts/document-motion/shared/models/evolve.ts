import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Document-motion's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): what `adoption` reads of each
// proposal, each action of the `adopt` kind by its motion and its place
// among the motion's actions, `n`, and the version it names, read of
// `motion:motion:propose` by the part of the entry its fold reads, the
// payload's `motion` and `actions`. The version's document, the document
// feat's, it leaves to the fold's check. The fold stays the authority:
// replay equality holds this evolve equal to `adoption`, row for row, as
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

// An action to adopt a version: its motion, its place among the motion's
// actions and the version it names.
export interface Moved {
  motion: string
  n: number
  version: string
}

// Document-motion's domain event: a motion proposed, with each of its
// actions to adopt, by its place, and the version it names, or none.
export type Event = { type: 'adopting'; n: number; motion: string; adopts: { n: number; version: string | null }[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { adopting: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// An action's key: its motion and its place.
export const moved = (a: { motion: string; n: number }) => `${a.motion}/${a.n}`

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`document-motion: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// An action's arguments, as an entry or a carried row holds them.
const args = (v: unknown): Record<string, unknown> => {
  const a = typeof v === 'string' ? JSON.parse(v) : v
  return a && typeof a === 'object' && !Array.isArray(a) ? (a as Record<string, unknown>) : {}
}

const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null)

// The domain event an entry of the log is, or null for one that is no
// proposal.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'motion:motion:propose') {
    return null
  }
  const actions = Array.isArray(p.actions) ? (p.actions as Record<string, unknown>[]) : []
  const adopts = actions.flatMap((a, i) => (a.kind === 'adopt' ? [{ n: i + 1, version: text(args(a.args).version) }] : []))
  return { type: 'adopting', n, motion: String(p.motion), adopts }
}

// The state after an event, from the one before it: each action to
// adopt the motion carries, by its place, and the version it names;
// refused where one names no version, as the fold refuses it. A fresh
// state, the one before it unchanged.
export function evolve(before: Map<string, Moved>, e: Event): Map<string, Moved> {
  if (e.adopts.length === 0) {
    return before
  }
  const s = new Map(before)
  for (const a of e.adopts) {
    if (a.version === null) {
      throw new Error(`document-motion: entry ${e.n} proposes ${e.motion}, whose action ${a.n} names no version to adopt`)
    }
    s.set(moved({ motion: e.motion, n: a.n }), { motion: e.motion, n: a.n, version: a.version })
  }
  return s
}

// The actions to adopt the log's founding, its first entry, carries, by
// motion and place; none for any other entry.
export function carried(entry: Entry): Map<string, Moved> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (tables.find((t) => t.table === 'motion.action')?.rows ?? []).filter((r) => r.kind === 'adopt')
  return new Map(rows.map((r) => {
    const a = { motion: String(r.motion), n: Number(r.n), version: String(args(r.args).version) }
    return [moved(a), a]
  }))
}

// The actions to adopt a log's settled entries make, in order: from
// those its founding carried, each event upcast from the version its
// entry was written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Moved> {
  let state = new Map<string, Moved>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
