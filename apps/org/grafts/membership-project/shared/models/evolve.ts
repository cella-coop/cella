import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { heldFor, roles, type Place } from './commands.ts'

import type { Pot } from './share.ts'

// Membership-project's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): the shares of each project's budget
// granted to members, by the id their entries name, and each project's
// project members, its lead and the rest, read by membership-project's
// own payload keys, those written whole replacing the ones before them
// and none, no lead and no members, leaving none. The project is the
// project feat's evolve's to make and the member membership's; this
// evolve makes only the shares and the project members. A share's circle, which no entry
// names, it leaves out. The folds stay the authority: its test
// holds a log folded by them and replayed by this evolve equal, row for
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

// A share as evolve holds it: its id, its project and member, its amount
// in the minor units of its currency, and the day it was granted.
export interface Shared {
  id: number
  project: string
  member: string
  currency: string
  amount: number
  granted: string
}


// Membership-project's state: its shares by id and each project's
// project members by project, its lead, or none, and its members, in the
// order named.
export interface Evolved {
  shares: Map<number, Shared>
  placed: Map<string, Place>
}

// Membership-project's domain events: a share granted, and a project's
// members placed, written whole. `crewed` is the same event as the op
// wrote it before its rename, `membership-project:project:crew`, frozen
// at v1: the log keeps it, and evolve reads it as `placed`.
export type Event =
  | ({ type: 'shared'; n: number } & Shared)
  | { type: 'placed'; n: number; project: string; lead: string | null; members: string[] }
  | { type: 'crewed'; n: number; project: string; lead: string | null; members: string[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { shared: 1, placed: 1, crewed: 1 } as const satisfies Versions<Event>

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
    throw new Error(`membership-project: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))

// A whole number of minor units an entry or a founding carries, refused
// past what a number holds exactly or as an earlier shape where it is not
// minor units: until launch a log is rebuilt, never upgraded.
const minor = (v: unknown, n: number, of: string): number => {
  const m = /^-?\d+$/.test(String(v)) ? Number(v) : Number.NaN
  if (!Number.isSafeInteger(m)) {
    throw new Error(`membership-project: entry ${n} carries ${of} with an amount of ${JSON.stringify(v)}, not in minor units; until launch a log is rebuilt, never upgraded: rebuild the database with cella db reset`)
  }
  return m
}

// The domain event an entry of the log is, or null for another slice's.
// A share is in the currency its entry names, `base`, the coop's, where
// it names none, as its fold reads it.
export function event(entry: Entry, base: string): Event | null {
  const { n, op, payload: p } = entry
  switch (op) {
    case 'membership-project:project:share':
      return {
        type: 'shared',
        n,
        id: Number(p.share),
        project: String(p.project),
        member: String(p.member),
        currency: typeof p.currency === 'string' ? p.currency : base,
        amount: minor(p.amount, n, `share ${String(p.share)}`),
        granted: String(p.granted),
      }
    case 'membership-project:project:place':
      return { type: 'placed', n, project: String(p.project), lead: text(p.lead), members: Array.isArray(p.members) ? p.members.map(String) : [] }
    case 'membership-project:project:crew':
      return { type: 'crewed', n, project: String(p.project), lead: text(p.lead), members: Array.isArray(p.members) ? p.members.map(String) : [] }
    default:
      return null
  }
}

// The state after an event, from the one before it, as its folds write
// it: a share granted under its id; a project's members replacing the
// ones before them whole, none, no lead and no members, leaving it none,
// and `crewed`, the frozen v1 of the op before its rename, read as
// `placed`; a fresh state, the one before it unchanged.
export function evolve(before: Evolved, e: Event): Evolved {
  switch (e.type) {
    case 'shared': {
      const share: Shared = { id: e.id, project: e.project, member: e.member, currency: e.currency, amount: e.amount, granted: e.granted }
      return { ...before, shares: new Map(before.shares).set(share.id, share) }
    }
    case 'crewed':
      return evolve(before, { ...e, type: 'placed' })
    case 'placed': {
      const placed = new Map(before.placed)
      if (e.lead === null && e.members.length === 0) {
        placed.delete(e.project)
      } else {
        placed.set(e.project, { project: e.project, lead: e.lead, members: e.members })
      }
      return { ...before, placed }
    }
  }
}

// What the log's founding, its first entry, carries of membership-project,
// its shares and its project members, the running tenures of its two
// roles held for each project among core's; none for any other entry.
export function carried(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const shares = new Map(
    rows('membership_project.share').map((r): [number, Shared] => [
      Number(r.id),
      { id: Number(r.id), project: String(r.project), member: String(r.member), currency: String(r.currency), amount: minor(r.amount, entry.n, `share ${String(r.id)}`), granted: String(r.granted) },
    ]),
  )
  const placed = new Map<string, Place>()
  const of = (project: string) => placed.get(project) ?? placed.set(project, { project, lead: null, members: [] }).get(project)!
  const running = rows('circle.tenure')
    .filter((r) => r.until === null || r.until === undefined)
    .filter((r) => typeof r.held === 'string' && r.held.startsWith(heldFor('')))
  for (const r of running) {
    const project = String(r.held).slice(heldFor('').length)
    if (r.role === roles.lead) {
      of(project).lead = String(r.holder)
    } else if (r.role === roles.member) {
      of(project).members.push(String(r.holder))
    }
  }
  for (const p of placed.values()) {
    p.members.sort()
  }
  return { shares, placed }

}

// The shares and project members a log's settled entries make, in order:
// from what its founding carried, each event upcast from the version its
// entry was written at to the latest and evolved on the state before it.
// `base` is the coop's base currency, `cella.base()`.
export function replay(entries: Iterable<Entry>, base: string): Evolved {
  let state: Evolved = { shares: new Map(), placed: new Map() }
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, base)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

// What a pick in membership-project's People popover on a project's page
// would leave what it shows, as the page shows at once while the write is
// under way (immediate intent): Place, the entry its command would log for
// the lead and the members its fields name, `by.fields.lead` and
// `by.fields.members` comma-separated, as its handler reads them, by
// `actor` on `day`, read as `event` reads it and evolved on the project
// members shown, the same evolve replay equality holds equal to the fold:
// those replaced whole, by name in the order the page reads them, or
// none. The page's data names no project, so they are evolved by a key
// of their own. Null for a lead or a member it does not offer, one not
// active, whose refusal the write's answer brings, and for any other
// write. Whether the project is live is its guard's, which still decides.
export function intended(action: string, p: Pot, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Pot | null {
  const lead = one(by.fields.lead)
  const named = one(by.fields.members).split(',').map((a) => a.trim()).filter(Boolean)
  const offered = new Map(p.members.map((m) => [m.address, m]))
  if (action !== 'place' || (lead && !offered.has(lead)) || named.some((a) => !offered.has(a))) {
    return null
  }
  const shown: Evolved = {
    shares: new Map(),
    placed: new Map(p.lead || p.placed.length ? [['', { project: '', lead: p.lead?.address ?? null, members: p.placed.flatMap((m) => (m.address ? [m.address] : [])) }]] : []),
  }
  const e = event({ n: 0, op: 'membership-project:project:place', actor: by.actor, date: by.day, payload: { project: '', lead: lead || null, members: named }, v: versions }, '')!
  const next = evolve(shown, e).placed.get('')
  const members = new Set(next?.members ?? [])
  return {
    ...p,
    lead: next?.lead ? (offered.get(next.lead) ?? null) : null,
    placed: p.members.filter((m) => members.has(m.address)),
  }
}
