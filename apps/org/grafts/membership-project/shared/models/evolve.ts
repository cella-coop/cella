import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Crew } from './actions.ts'
import type { Pot } from './share.ts'

// Membership-project's state evolved from its own domain events
// (architecture.md, "One command"): the shares of each project's budget
// granted to members, by the id their entries name, and each project's
// crew, its lead and its members, read by membership-project's own
// payload keys, a crew written whole replacing the one before it and one
// of no lead and no members leaving none. The project is the project
// feat's evolve's to make and the member membership's; this evolve makes
// only the shares and the crews. A share's circle, which no entry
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


// Membership-project's state: its shares by id and its crews by project,
// each crew its lead, or none, and its members, in the order named.
export interface Evolved {
  shares: Map<number, Shared>
  crews: Map<string, Crew>
}

// Membership-project's domain events: a share granted, and a crew
// written whole.
export type Event =
  | ({ type: 'shared'; n: number } & Shared)
  | { type: 'crewed'; n: number; project: string; lead: string | null; members: string[] }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { shared: 1, crewed: 1 } as const satisfies Versions<Event>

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
    case 'membership-project:project:crew':
      return { type: 'crewed', n, project: String(p.project), lead: text(p.lead), members: Array.isArray(p.members) ? p.members.map(String) : [] }
    default:
      return null
  }
}

// The state after an event, from the one before it, as its folds write
// it: a share granted under its id; a crew replacing the project's whole,
// one of no lead and no members leaving it none; a fresh state, the one
// before it unchanged.
export function evolve(before: Evolved, e: Event): Evolved {
  switch (e.type) {
    case 'shared': {
      const share: Shared = { id: e.id, project: e.project, member: e.member, currency: e.currency, amount: e.amount, granted: e.granted }
      return { ...before, shares: new Map(before.shares).set(share.id, share) }
    }
    case 'crewed': {
      const crews = new Map(before.crews)
      if (e.lead === null && e.members.length === 0) {
        crews.delete(e.project)
      } else {
        crews.set(e.project, { project: e.project, lead: e.lead, members: e.members })
      }
      return { ...before, crews }
    }
  }
}

// What the log's founding, its first entry, carries of membership-project,
// its shares and its crews; none for any other entry.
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
  const crews = new Map<string, Crew>()
  const crew = (project: string) => crews.get(project) ?? crews.set(project, { project, lead: null, members: [] }).get(project)!
  for (const r of rows('membership_project.lead')) {
    crew(String(r.project)).lead = String(r.member)
  }
  for (const r of rows('membership_project.member')) {
    crew(String(r.project)).members.push(String(r.member))
  }
  return { shares, crews }
}

// The shares and crews a log's settled entries make, in order: from what
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it. `base` is
// the coop's base currency, `cella.base()`.
export function replay(entries: Iterable<Entry>, base: string): Evolved {
  let state: Evolved = { shares: new Map(), crews: new Map() }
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
// under way (immediate intent): Crew, the entry its command would log for
// the lead and the members its fields name, `by.fields.lead` and
// `by.fields.members` comma-separated, as its handler reads them, by
// `actor` on `day`, read as `event` reads it and evolved on the crew
// shown, the same evolve replay equality holds equal to the fold: the
// crew replaced whole, its members by name in the order the page reads
// them, or none. The page's data names no project, so the crew is evolved
// by a key of its own. Null for a lead or a member it does not offer, one
// not active, whose refusal the write's answer brings, and for any other
// write. Whether the project is live is its guard's, which still decides.
export function intended(action: string, p: Pot, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Pot | null {
  const lead = one(by.fields.lead)
  const named = one(by.fields.members).split(',').map((a) => a.trim()).filter(Boolean)
  const offered = new Map(p.members.map((m) => [m.address, m]))
  if (action !== 'crew' || (lead && !offered.has(lead)) || named.some((a) => !offered.has(a))) {
    return null
  }
  const shown: Evolved = {
    shares: new Map(),
    crews: new Map(p.lead || p.crew.length ? [['', { project: '', lead: p.lead?.address ?? null, members: p.crew.map((m) => m.address) }]] : []),
  }
  const e = event({ n: 0, op: 'membership-project:project:crew', actor: by.actor, date: by.day, payload: { project: '', lead: lead || null, members: named }, v: versions }, '')!
  const next = evolve(shown, e).crews.get('')
  const members = new Set(next?.members ?? [])
  return {
    ...p,
    lead: next?.lead ? (offered.get(next.lead) ?? null) : null,
    crew: p.members.filter((m) => members.has(m.address)),
  }
}
