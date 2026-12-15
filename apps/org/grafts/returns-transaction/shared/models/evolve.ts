import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Returns-transaction's state evolved from its own domain events
// (architecture.md, "One command"): which entry posted each
// distribution, read by returns-transaction's own payload keys,
// `distribution` and `entry`, from the returns feat's distribution. The
// distribution is the returns feat's evolve's to mark and the entry the
// transaction feat's to post, from the same entry's `posting`; this
// evolve makes only the link. A link's circle, which no entry names, it
// leaves out. The folds stay the authority: its test holds a log folded
// by them and replayed by this evolve equal, row for row, as every e2e
// scenario folded holds its log (`_e2e/fold.ts`).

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

// A distribution's entry as evolve holds it, as
// `returns_transaction.distribution` names it.
export interface Link {
  distribution: string
  entry: string
}

// Returns-transaction's domain event: a distribution booked, by the
// entry that posted its split.
export type Event = { type: 'booked'; n: number; distribution: string; entry: string }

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
    throw new Error(`returns-transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's;
// refused, as its fold refuses it, where a distribution keeps no
// posting, so no fold rebuilds its entry.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'returns:distribution:distribute') {
    return null
  }
  if (p.posting === null || p.posting === undefined) {
    throw new Error(`returns-transaction: entry ${n} keeps no posting of ${p.distribution}, so no fold rebuilds it`)
  }
  return { type: 'booked', n, distribution: String(p.distribution), entry: String(p.entry) }
}

// The state after an event, from the one before it, as its fold writes
// it; a fresh state, the one before it unchanged. A distribution posts
// one entry, and an entry one distribution, as the table's keys hold
// them.
export function evolve(before: Map<string, Link>, e: Event): Map<string, Link> {
  const s = new Map(before)
  const was = s.get(e.distribution)
  if (was) {
    throw new Error(`returns-transaction: entry ${e.n} links ${e.distribution} to ${e.entry}, and ${was.entry} posted it already`)
  }
  for (const l of s.values()) {
    if (l.entry === e.entry) {
      throw new Error(`returns-transaction: entry ${e.n} links ${e.entry}, which posted ${l.distribution} already`)
    }
  }
  s.set(e.distribution, { distribution: e.distribution, entry: e.entry })
  return s
}

// The distributions' entries the log's founding, its first entry,
// carries, by distribution; none for any other entry.
export function carried(entry: Entry): Map<string, Link> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'returns_transaction.distribution')?.rows ?? []
  return new Map(rows.map((r) => [String(r.distribution), { distribution: String(r.distribution), entry: String(r.entry) }]))
}

// The distributions' entries a log's settled entries link, in order:
// from those its founding carried, each event upcast from the version its
// entry was written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Link> {
  let state = new Map<string, Link>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
