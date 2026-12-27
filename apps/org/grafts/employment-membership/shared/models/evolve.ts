import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Opened } from './path.ts'

// Employment-membership's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): each worker's candidacy, by the
// worker its entry names, read by employment-membership's own payload
// keys, `worker`, `from`, `to` and `shares`, opened on the entry's day,
// one to a worker. A candidacy's circle, which no entry names, it leaves
// out. The fold stays the authority: its test holds a log folded by it
// and replayed by this evolve equal, row for row, as every e2e scenario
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

// Employment-membership's domain event: a worker's candidacy opened, on
// the entry's day, its probation from and to and the shares pledged.
export type Event = { type: 'opened'; n: number; worker: string; from: string; to: string; shares: number; date: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { opened: 1 } as const satisfies Versions<Event>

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
    throw new Error(`employment-membership: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const { n, op, date, payload: p } = entry
  return op === 'employment-membership:candidacy:open'
    ? { type: 'opened', n, worker: String(p.worker), from: String(p.from), to: String(p.to), shares: Number(p.shares), date }
    : null
}

// The state after an event, from the one before it, as its fold writes
// it: the worker's candidacy, opened on the event's day; refused where
// the worker has one already, as the candidacy's key refuses it. A fresh
// state, the one before it unchanged.
export function evolve(before: Map<string, Opened>, e: Event): Map<string, Opened> {
  const was = before.get(e.worker)
  if (was) {
    throw new Error(`employment-membership: entry ${e.n} opens ${e.worker}'s candidacy, opened already on ${was.opened}`)
  }
  const s = new Map(before)
  s.set(e.worker, { worker: e.worker, from: e.from, to: e.to, shares: e.shares, opened: e.date })
  return s
}

// The candidacies the log's founding, its first entry, carries, by
// worker; none for any other entry.
export function carried(entry: Entry): Map<string, Opened> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'employment_membership.candidacy')?.rows ?? []
  return new Map(rows.map((r) => [String(r.worker), { worker: String(r.worker), from: String(r.from), to: String(r.to), shares: Number(r.shares), opened: String(r.opened) }]))
}

// The candidacies a log's settled entries make, in order: from the
// candidacies its founding carried, each event upcast from the version
// its entry was written at to the latest and evolved on the state before
// it.
export function replay(entries: Iterable<Entry>): Map<string, Opened> {
  let state = new Map<string, Opened>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
