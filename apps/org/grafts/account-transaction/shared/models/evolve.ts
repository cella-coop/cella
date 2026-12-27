import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Account-transaction's state evolved from its own domain event
// (architecture/record-changes.md, "One command"): each entry carried over from the
// coop's last tool, by `account-transaction:entry:carry`, with its date
// and the accounts it opened, read by account-transaction's own payload
// keys. The graft holds no table: the accounts are the account feat's
// evolve's to open and the entry the transaction feat's to post, each
// handed the part of a carry it makes, `opening` and `posting`, read by
// the same keys. The fold stays the authority: its test holds a log
// folded by it and replayed by this evolve equal, as every e2e scenario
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

// A carry as evolve holds it: the entry carried over, the date it is
// booked on and the accounts it opened, those the chart lacked.
export interface Carry {
  entry: string
  date: string
  opened: string[]
}

// Account-transaction's domain event: an entry carried over.
export type Event = { type: 'carried'; n: number; entry: string; date: string; opened: string[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { carried: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

const op = 'account-transaction:entry:carry'

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`account-transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  if (entry.op !== op) {
    return null
  }
  const p = entry.payload
  return { type: 'carried', n: entry.n, entry: String(p.entry), date: String(p.date), opened: ((p.opened as string[] | undefined) ?? []).map(String) }
}

// The accounts a carry asked to open, with their labels, which the
// account feat's evolve opens where the chart lacks them, as the fold
// hands them `account.fold_opening`; null for another slice's entry.
export function opening(entry: Entry): { code: string; label: string }[] | null {
  if (entry.op !== op) {
    return null
  }
  return ((entry.payload.accounts as { code: string; label: string }[] | undefined) ?? []).map((a) => ({ code: String(a.code), label: String(a.label) }))
}

// The entry a carry posts and its posting, the payload itself, which the
// transaction feat's evolve posts as the fold hands it
// `transaction.fold_record`; null for another slice's entry.
export function posting(entry: Entry): { entry: string; posting: Record<string, unknown> } | null {
  return entry.op === op ? { entry: String(entry.payload.entry), posting: entry.payload } : null
}

// The state after an event, from the one before it, as its fold makes
// it; a fresh state, the one before it unchanged. An entry is carried
// once, as the journal's keys hold it.
export function evolve(before: Map<string, Carry>, e: Event): Map<string, Carry> {
  if (before.has(e.entry)) {
    throw new Error(`account-transaction: entry ${e.n} carries ${e.entry} over, which is carried already`)
  }
  const s = new Map(before)
  s.set(e.entry, { entry: e.entry, date: e.date, opened: [...e.opened] })
  return s
}

// The carries a log's settled entries make, in order, each event upcast
// from the version its entry was written at to the latest and evolved on
// the state before it; none from the founding, which carries the journal
// and the chart, never a carry.
export function replay(entries: Iterable<Entry>): Map<string, Carry> {
  let state = new Map<string, Carry>()
  for (const entry of entries) {
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
