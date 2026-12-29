import type { Move, Moves, Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Membership, Status } from './member.ts'
import { status } from './status.ts'

// A membership's state evolved from its domain events (architecture/record-changes.md,
// "Lifecycles"): a membership invited, in its lifecycle's first status,
// by an invitation or an application, and moved by its lifecycle's step,
// which refuses a move from a status not its, as the trigger refuses it;
// membership's evolve keeps the rest of what an event changes. As its
// folds do, it leaves alone a membership a settled write could not have
// moved, as an admission of a member admitted already or an ending of one
// who stands so already (`017-folds.sql`). The folds stay the authority:
// its test holds a log folded by them and replayed by this evolve equal,
// membership by membership, as every e2e scenario folded holds its log
// (`_e2e/fold.ts`). Shares an extender credits (`membership.fold_credit`,
// as returns:part:employ's fold calls it) it applies as `credited`, which
// the graft that credits them hands it, read by that graft's own key: what
// the member holds once it credits them, while they are active on its
// entry's day, as the fold sets it.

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

// A membership as evolve makes it from the log: as `membership.member`
// holds it, but its circle, the assembly's.
export interface Evolved {
  address: string
  status: Status
  since: string | null
  shares: number
  invited: string | null
  applied: string | null
  suspended: string | null
  reinstated: string | null
  exited: string | null
  exit: 'withdrew' | 'excluded' | null
}

// Membership's domain events, each an entry of one of its commands read
// as its folds read it: the day is the entry's date.
export type Event =
  | { type: 'invited'; n: number; member: string; day: string }
  | { type: 'applied'; n: number; member: string; day: string }
  | { type: 'admitted'; n: number; member: string; day: string; shares: number }
  | { type: 'suspended' | 'reinstated' | 'excluded' | 'withdrew'; n: number; member: string; day: string }
  | { type: 'credited'; n: number; member: string; day: string; holds: number }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { invited: 1, applied: 1, admitted: 1, suspended: 1, reinstated: 1, excluded: 1, withdrew: 1, credited: 1 } as const satisfies Versions<Event>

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
    throw new Error(`membership: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The event of what a member holds once a graft's write credits them
// shares, as its fold calls `membership.fold_credit(member, holds)` on the
// entry's day.
export const credited = (n: number, member: string, day: string, holds: number): Event => ({ type: 'credited', n, member, day, holds })

// The domain event an entry of the log is, or null for one that changes
// no membership: a link, an acceptance or an erasure.
export function event(entry: Entry): Event | null {
  const member = String(entry.payload.member)
  const at = { n: entry.n, member, day: entry.date }
  switch (entry.op) {
    case 'membership:member:invite':
      return { type: 'invited', ...at }
    case 'membership:member:apply':
      return { type: 'applied', ...at }
    case 'membership:member:admit':
      return { type: 'admitted', ...at, shares: Number(entry.payload.shares) }
    case 'membership:member:suspend':
      return { type: 'suspended', ...at }
    case 'membership:member:reinstate':
      return { type: 'reinstated', ...at }
    case 'membership:member:exclude':
      return { type: 'excluded', ...at }
    case 'membership:member:withdraw':
      return { type: 'withdrew', ...at }
    default:
      return null
  }
}

// Whether the membership is active on `day`, as `membership.active` reads
// it: admitted by then, and neither suspended nor gone that day.
function active(s: Evolved, day: string): boolean {
  if (s.since !== null && s.since > day) {
    return false
  }
  const suspended = s.suspended !== null && s.suspended <= day
  switch (s.status) {
    case 'active':
      return !(suspended && s.reinstated !== null && s.reinstated > day)
    case 'suspended':
      return s.suspended !== null && s.suspended > day
    case 'exited':
      return s.exited !== null && s.exited > day && !(suspended && (s.reinstated === null || s.reinstated > day))
    default:
      return false
  }
}

const invited = (e: Event): Evolved => ({
  address: e.member,
  status: status.states[0].value,
  since: null,
  shares: 0,
  invited: e.day,
  applied: e.type === 'applied' ? e.day : null,
  suspended: null,
  reinstated: null,
  exited: null,
  exit: null,
})

// The membership after an event, from the one before it: an invitation
// from none, in its lifecycle's first status; an application from none,
// invited and applied that day, or of one invited who has not applied
// yet, and changing no other; any other event on a membership that is
// there, by its lifecycle's step, but where its fold takes no row; and a
// credit, what the member holds once it credits them, only while they are
// active on its day, as `membership.fold_credit` sets it.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'invited') {
    if (s) {
      throw new Error(`membership: entry ${e.n} invites ${e.member}, who is there already`)
    }
    return invited(e)
  }
  if (e.type === 'applied') {
    if (!s) {
      return invited(e)
    }
    return s.status === 'invited' && s.applied === null ? { ...s, applied: e.day } : s
  }
  if (!s) {
    throw new Error(`membership: entry ${e.n} has ${e.member} ${e.type}, whom no invitation made`)
  }
  switch (e.type) {
    case 'admitted':
      return s.status === 'invited' ? { ...status.step(s, 'membership:member:admit', e.day), shares: e.shares } : s
    case 'suspended':
      return s.status === 'suspended' ? s : { ...status.step(s, 'membership:member:suspend', e.day), reinstated: null, exit: null }
    case 'reinstated':
      return s.status === 'suspended' ? status.step(s, 'membership:member:reinstate', e.day) : s
    case 'excluded':
      return s.status === 'exited' ? s : { ...status.step(s, 'membership:member:exclude', e.day), exit: 'excluded' }
    case 'withdrew':
      return s.status === 'exited' ? s : { ...status.step(s, 'membership:member:withdraw', e.day), exit: 'withdrew' }
    case 'credited':
      return active(s, e.day) ? { ...s, shares: e.holds } : s
  }
}

// The founders a founding made members, under `founders` by membership's
// own keys, as `membership.fold_founders` inserts them: each invited,
// then admitted with the shares it names, on the entry's day. The
// founding's own entry carries them as membership's part of it, so its
// replay reads them by this.
export function founders(entry: Entry): Event[] {
  const { n, date: day, payload: p } = entry
  return ((p.founders as Record<string, unknown>[] | undefined) ?? []).flatMap((f): Event[] => {
    const member = String(f.member)
    return [
      { type: 'invited', n, member, day },
      { type: 'admitted', n, member, day, shares: Number(f.shares) },
    ]
  })
}

// The memberships the log's founding, its first entry, carries, as
// evolve holds them, each as `membership.member` held it but its circle;
// none for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  const day = (v: unknown) => (v === null || v === undefined ? null : String(v))
  return (tables.find((t) => t.table === 'membership.member')?.rows ?? []).map((r) => ({
    address: String(r.address),
    status: r.status as Status,
    since: day(r.since),
    shares: Number(r.shares),
    invited: day(r.invited),
    applied: day(r.applied),
    suspended: day(r.suspended),
    reinstated: day(r.reinstated),
    exited: day(r.exited),
    exit: (r.exit ?? null) as Evolved['exit'],
  }))
}

// The memberships a log's settled entries make, in order: from the rows
// its founding carried, the credits a graft's write hands it through
// `membership.fold_credit`, as `grafted` reads them from its entry, then
// the entry's own event, or its founders' where it founds them, each upcast from the version its entry was
// written at to the latest and evolved on the membership it names.
export function replay(entries: Iterable<Entry>, grafted?: (entry: Entry) => Event[]): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.address, row)
    }
    for (const was of grafted?.(entry) ?? []) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.member, evolve(state.get(e.member) ?? null, e))
    }
    const own = entry.op === 'membership:member:found' ? founders(entry) : [event(entry)]
    for (const was of own) {
      if (was) {
        const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
        state.set(e.member, evolve(state.get(e.member) ?? null, e))
      }
    }
  }
  return state
}

// What a write of a membership's page would leave it, as the page shows
// at once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the membership shown by `evolve`, the same evolve replay
// equality holds equal to the folds. What evolve keeps that the page does
// not show, an application's day and how the membership ended, stays
// out, and the rest of the page, its devices and links, stays its own.
// The page offers one such write, the member's own Withdraw; every other
// write, an admission, a suspension or an erasure among them, is
// predicted by none and shows its result once it settles. Null too for a
// page with no membership, and for a withdrawal its lifecycle does not
// make from the status shown, whose refusal the write's answer brings.
// The server's guard still decides whether the write may be made.
const predicted = new Set(['withdraw'])

export function intended(action: string, s: Membership | undefined, by: { actor: string; day: string }): Membership | null {
  const m = predicted.has(action) ? s?.member : undefined
  const e = m && event({ n: 0, op: `membership:member:${action}`, actor: by.actor, date: by.day, payload: { member: m.address }, v: versions })
  const move: Move | undefined = (status.moves as Moves)[`membership:member:${action}`]
  if (!s || !m || !e || (move && !move.from.includes(m.status))) {
    return null
  }
  const { applied: _, exit: __, ...next } = evolve({ ...m, applied: null, exit: null }, e)
  return { ...s, member: { ...m, ...next } }
}
