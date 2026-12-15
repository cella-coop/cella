import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Core's circles evolved from their domain events (architecture.md,
// "Layers and state"): a circle made, amended and its layout arranged; a
// role made and amended; a seat added and removed, a role seated in a
// circle and unseated; and a member an admission seats, each as its fold
// in `011-folds.sql` applies its entry. The folds stay the authority:
// circle's slice test holds a log folded by them and replayed by this
// evolve equal, table by table, as every e2e scenario folded holds its
// log (`_e2e/fold.ts`). What a circle's copies of the default bundle
// make, its mandates, and the grantees a circle or a role brings, are
// left out; a circle's icon, shown groups, hidden items, enabled
// features, installs and views are its next change's.

// An entry of the log, as evolve reads it.
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
  // The version of each domain event its op makes, as the notary stamped
  // it when it was appended (`$v`).
  v: Readonly<Record<string, number>>
}

// A circle as `circle.circle` holds it, but its icon.
export interface EvolvedCircle {
  id: string
  name: string
  assembly: boolean
  purpose: string
  procedure: string
}

// A role as `circle.role` holds it.
export interface EvolvedRole {
  id: string
  circle: string
  name: string
  duty: string
  holders: number | null
}

// A membership of a circle as `circle.member` holds it: a person's or a
// role's.
export interface EvolvedMember {
  id: number
  circle: string
  person: string | null
  role: string | null
  since: string | null
  until: string | null
}

// A tenure of a role as `circle.tenure` holds it.
export interface EvolvedTenure {
  id: number
  holder: string
  role: string
  circle: string
  since: string | null
  until: string | null
}

// A group of the layout as `circle.feature_group` holds it.
export interface EvolvedGroup {
  id: string
  name: string
  position: number
}

// A menu item of the layout as `circle.feature` holds it.
export interface EvolvedFeature {
  feat: string
  group: string
  position: number
}

// What circle's evolve holds: its circles and roles by id, its
// memberships and tenures by seat id, the layout's groups by id and menu
// items by feat, and the features it knew when last arranged.
export interface Evolved {
  circles: Map<string, EvolvedCircle>
  roles: Map<string, EvolvedRole>
  members: Map<number, EvolvedMember>
  tenures: Map<number, EvolvedTenure>
  groups: Map<string, EvolvedGroup>
  features: Map<string, EvolvedFeature>
  known: Set<string>
}

// Circle's domain events, each an entry of one of its commands read as
// its folds read it: a seat's day is the entry's date. `was` is what the
// entry says the record was, which evolve refuses where it is not.
export type Event =
  | { type: 'created'; n: number; circle: string; name: string; purpose: string }
  | { type: 'amended'; n: number; circle: string; was: Record<string, unknown>; name: string | null; purpose: string | null; procedure: string | null }
  | { type: 'arranged'; n: number; circle: string; was: string; features: string; groups: string[]; installed: string[] }
  | { type: 'made'; n: number; role: string; circle: string; name: string; duty: string; holders: number | null }
  | { type: 'remade'; n: number; role: string; was: Record<string, unknown>; name: string | null; duty: string | null; holders?: number | null }
  | { type: 'seated'; n: number; seat: number; circle: string; member: string; role: string | null; day: string }
  | { type: 'unseated'; n: number; seat: number; role: string | null; day: string }
  | { type: 'joined'; n: number; seat: number; circle: string; role: string; day: string }
  | { type: 'left'; n: number; seat: number; day: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = {
  created: 1, amended: 1, arranged: 1, made: 1, remade: 1, seated: 1, unseated: 1, joined: 1, left: 1,
} as const satisfies Versions<Event>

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
    throw new Error(`circle: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// What another slice's write carries for circle to seat, read by
// circle's own keys, `seat`, `circle` and `member`, or null for an entry
// that seats no one: an admission a carried motion makes, as
// `circle.fold_admitting` reads it. The shell names the op, since a
// feat names no other feat's.
export type Admits = (entry: Entry) => Record<string, unknown> | null

const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : [])

// The domain event an entry of the log is, or null for one that changes
// none of circle's structure, roles, seats or layout.
export function event(entry: Entry, admits: Admits = () => null): Event | null {
  const p = entry.payload
  const at = { n: entry.n }
  switch (entry.op) {
    case 'circle:circle:create':
      return { type: 'created', ...at, circle: String(p.circle), name: String(p.name), purpose: String(p.purpose) }
    case 'circle:circle:amend':
      return {
        type: 'amended', ...at, circle: String(p.circle), was: (p.was as Record<string, unknown> | undefined) ?? {},
        name: text(p.name), purpose: text(p.purpose), procedure: text(p.procedure),
      }
    case 'circle:circle:arrange':
    case 'circle:feature:arrange':
      return {
        type: 'arranged', ...at, circle: String(p.circle), was: String(p.was ?? ''), features: String(p.features ?? ''),
        groups: list(p.groups), installed: list(p.installed),
      }
    case 'circle:role:make':
      return {
        type: 'made', ...at, role: String(p.role), circle: String(p.circle), name: String(p.name), duty: text(p.duty) ?? '',
        holders: p.holders === null || p.holders === undefined ? null : Number(p.holders),
      }
    case 'circle:role:amend':
      return {
        type: 'remade', ...at, role: String(p.role), was: (p.was as Record<string, unknown> | undefined) ?? {}, name: text(p.name), duty: text(p.duty),
        ...('holders' in p ? { holders: p.holders === null ? null : Number(p.holders) } : {}),
      }
    case 'circle:seat:add':
      return { type: 'seated', ...at, seat: Number(p.seat), circle: String(p.circle), member: String(p.member), role: text(p.role) || null, day: entry.date }
    case 'circle:seat:remove':
      return { type: 'unseated', ...at, seat: Number(p.seat), role: text(p.role) || null, day: entry.date }
    case 'circle:role:seat':
      return { type: 'joined', ...at, seat: Number(p.seat), circle: String(p.circle), role: String(p.role), day: entry.date }
    case 'circle:role:unseat':
      return { type: 'left', ...at, seat: Number(p.seat), day: entry.date }
  }
  const a = admits(entry)
  if (a && a.seat !== null && a.seat !== undefined) {
    return { type: 'seated', ...at, seat: Number(a.seat), circle: String(a.circle), member: String(a.member), role: 'member', day: entry.date }
  }
  return null
}

// A listing of the layout read into its menu items, as `circle.listed`
// reads it: the runs separated by semicolons, a group's after its name
// and a colon, the items by commas, each placed from 0 in the listing's
// order.
export function listed(listing: string): { feat: string; position: number; group: string | null }[] {
  const trim = (s: string) => s.replace(/^ +| +$/g, '')
  const out: { feat: string; position: number; group: string | null }[] = []
  for (const run of listing.split(';')) {
    const colon = run.indexOf(':')
    const group = colon >= 0 ? trim(run.slice(0, colon)) : null
    for (const f of (colon >= 0 ? run.slice(colon + 1) : run).split(',')) {
      if (trim(f) !== '') {
        out.push({ feat: trim(f), position: out.length, group })
      }
    }
  }
  return out
}

// The layout spelt as one listing, as `circle.layout` spells it: each run
// of a group's items after its name and a colon, the runs separated by
// `; `, the items by `, `.
export function layout(s: Evolved): string {
  const items = [...s.features.values()].sort((a, b) => a.position - b.position)
  const runs: { group: string | null; feats: string[] }[] = []
  for (const f of items) {
    const name = s.groups.get(f.group)?.name ?? null
    const last = runs.at(-1)
    if (last && last.group === name) {
      last.feats.push(f.feat)
    } else {
      runs.push({ group: name, feats: [f.feat] })
    }
  }
  return runs.map((r) => (r.group === null ? '' : `${r.group}: `) + r.feats.join(', ')).join('; ')
}

// Each key of `was` whose value is not the record's.
const unlike = (was: Record<string, unknown>, held: Record<string, unknown>) =>
  Object.entries(was).filter(([k, v]) => JSON.stringify(held[k] ?? null) !== JSON.stringify(v ?? null))

// The state after an event, from the one before it: a circle made by its
// creation, a role by its making; a seat by its adding, a role's
// membership by its seating and a member's tenure by an admission, each
// from the entry's day; an amendment from what it says the record was,
// keeping each term it carries none of; a seat ended on the entry's day,
// none where it names no seat there; and the layout made the listing an
// arrangement carries, its groups by the ids it gives, from the layout it
// says it was, knowing the features it says were installed. As the folds
// do, it refuses an amendment or an arrangement of a record that is not
// there, or that was not what its entry says.
export function evolve(s: Evolved, e: Event): Evolved {
  switch (e.type) {
    case 'created': {
      const circles = new Map(s.circles)
      circles.set(e.circle, { id: e.circle, name: e.name, assembly: false, purpose: e.purpose, procedure: 'consent' })
      return { ...s, circles }
    }
    case 'amended': {
      const c = s.circles.get(e.circle)
      if (!c) {
        throw new Error(`circle: entry ${e.n} amends ${e.circle}, which evolve has no circle of`)
      }
      if (unlike(e.was, { name: c.name, purpose: c.purpose, procedure: c.procedure }).length > 0) {
        throw new Error(`circle: entry ${e.n} says ${e.circle} was ${JSON.stringify(e.was)}, where evolve has ${JSON.stringify(c)}`)
      }
      const circles = new Map(s.circles)
      circles.set(e.circle, { ...c, name: e.name ?? c.name, purpose: e.purpose ?? c.purpose, procedure: e.procedure ?? c.procedure })
      return { ...s, circles }
    }
    case 'arranged': {
      if (!s.circles.has(e.circle)) {
        throw new Error(`circle: entry ${e.n} arranges ${e.circle}, which evolve has no circle of`)
      }
      const was = layout(s)
      if (was !== e.was) {
        throw new Error(`circle: entry ${e.n} says the features of ${e.circle} were ${e.was}, where evolve has ${was}`)
      }
      const items = listed(e.features)
      const names = [...new Set(items.map((i) => i.group).filter((g): g is string => g !== null))]
      if (names.length !== e.groups.length) {
        throw new Error(`circle: the layout names ${names.length} groups and gives ${e.groups.length} ids`)
      }
      return {
        ...s,
        groups: new Map(names.map((name, i) => [e.groups[i], { id: e.groups[i], name, position: i }])),
        features: new Map(items.map((i) => [i.feat, { feat: i.feat, group: e.groups[names.indexOf(i.group ?? '')], position: i.position }])),
        known: new Set(e.installed),
      }
    }
    case 'made': {
      const roles = new Map(s.roles)
      roles.set(e.role, { id: e.role, circle: e.circle, name: e.name, duty: e.duty, holders: e.holders })
      return { ...s, roles }
    }
    case 'remade': {
      const r = s.roles.get(e.role)
      if (!r) {
        throw new Error(`circle: entry ${e.n} amends the ${e.role} role, which evolve has none of`)
      }
      if (unlike(e.was, { name: r.name, duty: r.duty, holders: r.holders }).length > 0) {
        throw new Error(`circle: entry ${e.n} says the ${e.role} role was ${JSON.stringify(e.was)}, where evolve has ${JSON.stringify(r)}`)
      }
      const roles = new Map(s.roles)
      roles.set(e.role, { ...r, name: e.name ?? r.name, duty: e.duty ?? r.duty, holders: e.holders === undefined ? r.holders : e.holders })
      return { ...s, roles }
    }
    case 'seated':
      if (e.role === null) {
        return { ...s, members: new Map(s.members).set(e.seat, { id: e.seat, circle: e.circle, person: e.member, role: null, since: e.day, until: null }) }
      }
      return { ...s, tenures: new Map(s.tenures).set(e.seat, { id: e.seat, holder: e.member, role: e.role, circle: e.circle, since: e.day, until: null }) }
    case 'joined':
      return { ...s, members: new Map(s.members).set(e.seat, { id: e.seat, circle: e.circle, person: null, role: e.role, since: e.day, until: null }) }
    case 'unseated':
    case 'left': {
      const tenure = e.type === 'unseated' && e.role !== null
      const held = tenure ? s.tenures.get(e.seat) : s.members.get(e.seat)
      if (!held) {
        return s
      }
      return tenure
        ? { ...s, tenures: new Map(s.tenures).set(e.seat, { ...(held as EvolvedTenure), until: e.day }) }
        : { ...s, members: new Map(s.members).set(e.seat, { ...(held as EvolvedMember), until: e.day }) }
    }
  }
}

// The state the log's founding, its first entry, carries, as evolve
// holds it: each of circle's tables evolve makes, as the founding held
// it; null for any other entry.
export function carried(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (name: string) => tables.find((t) => t.table === name)?.rows ?? []
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return {
    circles: new Map(rows('circle.circle').map((r) => [String(r.id), {
      id: String(r.id), name: String(r.name), assembly: Boolean(r.assembly), purpose: String(r.purpose), procedure: String(r.procedure),
    }])),
    roles: new Map(rows('circle.role').map((r) => [String(r.id), {
      id: String(r.id), circle: String(r.circle), name: String(r.name), duty: String(r.duty), holders: num(r.holders),
    }])),
    members: new Map(rows('circle.member').map((r) => [Number(r.id), {
      id: Number(r.id), circle: String(r.circle), person: text(r.person), role: text(r.role), since: text(r.since), until: text(r.until),
    }])),
    tenures: new Map(rows('circle.tenure').map((r) => [Number(r.id), {
      id: Number(r.id), holder: String(r.holder), role: String(r.role), circle: String(r.circle), since: text(r.since), until: text(r.until),
    }])),
    groups: new Map(rows('circle.feature_group').map((r) => [String(r.id), { id: String(r.id), name: String(r.name), position: Number(r.position) }])),
    features: new Map(rows('circle.feature').map((r) => [String(r.feat), { feat: String(r.feat), group: String(r.group), position: Number(r.position) }])),
    known: new Set(rows('circle.known').map((r) => String(r.feat))),
  }
}

// A state holding nothing.
export const none = (): Evolved => ({
  circles: new Map(), roles: new Map(), members: new Map(), tenures: new Map(), groups: new Map(), features: new Map(), known: new Set(),
})

// The state a log's settled entries make, in order: from the state its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it, the
// members an admission seats among them (`admits`). An admission's entry
// is another slice's, stamped with that slice's versions alone, since a
// feat registers versions for its own ops only: the seat circle reads
// from it by its own keys is made at its latest, as an `erased` a
// replay makes from an erasure is.
export function replay(entries: Iterable<Entry>, admits: Admits = () => null): Evolved {
  let state = none()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, admits)
    if (was) {
      const from = entry.op.startsWith('circle:') ? written(entry, was.type) : versions[was.type]
      state = evolve(state, upcast<Event>(versions, upcasters, was, from))
    }
  }
  return state
}
