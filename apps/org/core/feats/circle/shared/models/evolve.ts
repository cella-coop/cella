import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Core's circles evolved from their domain events (architecture/getting-there.md,
// "Layers and state"): the root founded with its founders seated; a
// circle made, amended and its layout arranged; a
// role made and amended; a seat added and removed, a role seated in a
// circle and unseated; and a member an admission seats, each as its fold
// in `011-folds.sql` applies its entry. The folds stay the authority:
// circle's slice test holds a log folded by them and replayed by this
// evolve equal, table by table, as every e2e scenario folded holds its
// log (`_e2e/fold.ts`). What a circle's copies of the default bundle
// make, its mandates, and the grantees a circle or a role brings, are
// left out. A circle's own rows follow its writes too: a group shown, a
// menu item hidden and a feature enabled or not, its icon and its saved
// views; and the coop's installs, each feat installed, retired and
// reinstated, as `012-features.sql` to `017-retire.sql` fold them.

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

// A circle as `circle.circle` holds it.
export interface EvolvedCircle {
  id: string
  name: string
  assembly: boolean
  purpose: string
  procedure: string
  icon: string | null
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

// A tenure of a role as `circle.tenure` holds it, `held` the record it
// is held for, a Ref, or null.
export interface EvolvedTenure {
  id: number
  holder: string
  role: string
  circle: string
  held: string | null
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

// A group a circle shows, as `circle.shown` holds it.
export interface EvolvedShown {
  circle: string
  group: string
}

// A menu item a circle hides, as `circle.hidden` holds it; a feature a
// circle enables, as `circle.enabled_feature` holds it.
export interface EvolvedItem {
  circle: string
  feat: string
}

// A feat the coop installed, as `circle.installed_feat` holds it: the
// day it retired it, null while it is installed.
export interface EvolvedInstall {
  feat: string
  retired: string | null
}

// A circle's saved view, as `circle.view` holds it, its spec the JSON
// its entry carries.
export interface EvolvedView {
  id: string
  circle: string
  collection: string
  name: string
  spec: unknown
  published: boolean
}

// What circle's evolve holds: its circles and roles by id, its
// memberships and tenures by seat id, the layout's groups by id and menu
// items by feat, the features it knew when last arranged; each circle's
// shown groups, hidden items and enabled features by the circle and the
// row's group or feat (`key`), the coop's installs by feat and the views
// by id.
export interface Evolved {
  circles: Map<string, EvolvedCircle>
  roles: Map<string, EvolvedRole>
  members: Map<number, EvolvedMember>
  tenures: Map<number, EvolvedTenure>
  groups: Map<string, EvolvedGroup>
  features: Map<string, EvolvedFeature>
  known: Set<string>
  shown: Map<string, EvolvedShown>
  hidden: Map<string, EvolvedItem>
  enabled: Map<string, EvolvedItem>
  installs: Map<string, EvolvedInstall>
  views: Map<string, EvolvedView>
}

// The key of a circle's row of a group or a feat.
export const key = (circle: string, of: string): string => `${circle}/${of}`

// Circle's domain events, each an entry of one of its commands read as
// its folds read it: a seat's day and a retire's are the entry's date.
// `was` is what the entry says the record was, which evolve refuses
// where it is not.
export type Event =
  | { type: 'created'; n: number; circle: string; name: string; purpose: string }
  | { type: 'rooted'; n: number; circle: string; name: string; purpose: string; procedure: string; seats: { seat: number; member: string }[]; day: string }
  | { type: 'amended'; n: number; circle: string; was: Record<string, unknown>; name: string | null; purpose: string | null; procedure: string | null }
  | { type: 'arranged'; n: number; circle: string; was: string; features: string; groups: string[]; installed: string[] }
  | { type: 'made'; n: number; role: string; circle: string; name: string; duty: string; holders: number | null }
  | { type: 'remade'; n: number; role: string; was: Record<string, unknown>; name: string | null; duty: string | null; holders?: number | null }
  | { type: 'seated'; n: number; seat: number; circle: string; member: string; role: string | null; day: string }
  | { type: 'tenured'; n: number; seat: number; circle: string; member: string; role: string; record: string; day: string }
  | { type: 'unseated'; n: number; seat: number; role: string | null; day: string }
  | { type: 'joined'; n: number; seat: number; circle: string; role: string; day: string }
  | { type: 'left'; n: number; seat: number; day: string }
  | { type: 'shown'; n: number; circle: string; group: string; shown: boolean; was: boolean }
  | { type: 'hidden'; n: number; circle: string; item: string; hidden: boolean; was: boolean }
  | { type: 'enabled'; n: number; circle: string; feature: string; enabled: boolean; was: boolean }
  | { type: 'iconed'; n: number; circle: string; icon: string | null }
  | { type: 'viewed'; n: number; view: string; circle: string; collection: string; name: string; spec: unknown; published: boolean }
  | { type: 'installed'; n: number; feats: string[]; was: string[] }
  | { type: 'retired'; n: number; feats: string[]; was: string[]; day: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = {
  created: 1, rooted: 1, amended: 1, arranged: 1, made: 1, remade: 1, seated: 1, tenured: 1, unseated: 1, joined: 1, left: 1,
  shown: 1, hidden: 1, enabled: 1, iconed: 1, viewed: 1, installed: 1, retired: 1,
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
// that seats no one: an admission, which makes the admitted a member of
// the root circle, a plain member with no role, as
// `circle.fold_admitting` reads it. The shell names the op, since a feat
// names no other feat's.
export type Admits = (entry: Entry) => Record<string, unknown> | null

// What another slice's write carries of the tenures it seated and ended
// for a record by core's published tenure write, under `tenures`, by
// circle's own keys, or null for an entry that seats no one, as
// `circle.fold_tenures` reads it. The shell names the op, as it names an
// admission's.
export type Holds = (entry: Entry) => { ended?: unknown[]; seated?: Record<string, unknown>[] } | null

// What another slice's write carries of the circle memberships it made
// and ended by core's published writes, `joining` and `parting`, under
// `members`, by circle's own keys, or null for an entry that makes and
// ends none, as `circle.fold_members` reads it: a worker's hire and
// leaving. The shell names the op, as it names an admission's.
export type Joins = (entry: Entry) => { joined?: Record<string, unknown>[]; parted?: Record<string, unknown>[] } | null

// The events an entry's tenures are, in the order `circle.fold_tenures`
// applies them: each it ended, then each it seated, by its seat id.
function tenured(entry: Entry, holds: Holds): Event[] {
  const t = holds(entry)
  if (!t) {
    return []
  }
  const at = { n: entry.n }
  return [
    ...(t.ended ?? []).map((seat): Event => ({ type: 'unseated', ...at, seat: Number(seat), role: 'held', day: entry.date })),
    ...(t.seated ?? []).map((s): Event => ({
      type: 'tenured', ...at, seat: Number(s.seat), circle: String(s.circle), member: String(s.member), role: String(s.role), record: String(s.held), day: entry.date,
    })),
  ]
}

// The events an entry's circle memberships are, in the order
// `circle.fold_members` applies them: each it parted, on the day it names,
// then each it joined, from the entry's day, by its seat id.
function membered(entry: Entry, joins: Joins): Event[] {
  const m = joins(entry)
  if (!m) {
    return []
  }
  const at = { n: entry.n }
  return [
    ...(m.parted ?? []).map((p): Event => ({ type: 'unseated', ...at, seat: Number(p.seat), role: null, day: String(p.until) })),
    ...(m.joined ?? []).map((j): Event => ({
      type: 'seated', ...at, seat: Number(j.seat), circle: String(j.circle), member: String(j.member), role: null, day: entry.date,
    })),
  ]
}

const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : [])

// The root a founding made, under `root` by circle's own keys, as
// `circle.fold_root` inserts it: the assembly by its id, name, purpose
// and procedure, and each founder's seat in it from the entry's day, a
// member of the root circle as an admitted member comes to be one. The founding's own entry carries it as circle's
// part of it, so its shell reads it by this.
export function rooted(entry: Entry): Event {
  const r = (entry.payload.root ?? {}) as Record<string, unknown>
  const seats = (Array.isArray(r.seats) ? r.seats : []) as Record<string, unknown>[]
  return {
    type: 'rooted', n: entry.n, circle: String(r.circle), name: String(r.name), purpose: String(r.purpose ?? ''), procedure: String(r.procedure),
    seats: seats.map((s) => ({ seat: Number(s.seat), member: String(s.member) })), day: entry.date,
  }
}

// What else a founding made of circle's, after its root, in the order
// `circle.fold_root` writes it: each circle made beside the root, under
// `circles`, as a creation makes one, with its founders seated in it from
// the entry's day; and the feats it installed, under `installs`, as an
// install makes them on a coop that has none. Each event is made at its
// latest version, as an admission's is, since the founding's entry is
// stamped with `rooted`'s alone. None for any other entry.
export function beside(entry: Entry): Event[] {
  if (entry.op !== 'circle:circle:found') {
    return []
  }
  const at = { n: entry.n }
  const circles = (Array.isArray(entry.payload.circles) ? entry.payload.circles : []) as Record<string, unknown>[]
  const installs = list(entry.payload.installs)
  return [
    ...circles.flatMap((c): Event[] => [
      { type: 'created', ...at, circle: String(c.circle), name: String(c.name), purpose: String(c.purpose ?? '') },
      ...((Array.isArray(c.seats) ? c.seats : []) as Record<string, unknown>[]).map((s): Event => ({
        type: 'seated', ...at, seat: Number(s.seat), circle: String(c.circle), member: String(s.member), role: null, day: entry.date,
      })),
    ]),
    ...(installs.length > 0 ? [{ type: 'installed' as const, ...at, feats: installs, was: [] }] : []),
  ]
}

// The domain event an entry of the log is, or null for one that changes
// none of circle's structure, roles, seats, layout, features, installs
// or views.
export function event(entry: Entry, admits: Admits = () => null): Event | null {
  const p = entry.payload
  const at = { n: entry.n }
  switch (entry.op) {
    case 'circle:circle:create':
      return { type: 'created', ...at, circle: String(p.circle), name: String(p.name), purpose: String(p.purpose) }
    case 'circle:circle:found':
      return rooted(entry)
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
      if (text(p.held) && text(p.role)) {
        return {
          type: 'tenured', ...at, seat: Number(p.seat), circle: String(p.circle), member: String(p.member), role: String(p.role),
          record: String(p.held), day: entry.date,
        }
      }
      return { type: 'seated', ...at, seat: Number(p.seat), circle: String(p.circle), member: String(p.member), role: text(p.role) || null, day: entry.date }
    case 'circle:seat:remove':
      return { type: 'unseated', ...at, seat: Number(p.seat), role: text(p.role) || null, day: entry.date }
    case 'circle:role:seat':
      return { type: 'joined', ...at, seat: Number(p.seat), circle: String(p.circle), role: String(p.role), day: entry.date }
    case 'circle:role:unseat':
      return { type: 'left', ...at, seat: Number(p.seat), day: entry.date }
    case 'circle:group:show':
    case 'circle:circle:show':
      return { type: 'shown', ...at, circle: String(p.circle), group: String(p.group), shown: p.shown === true, was: p.was === true }
    case 'circle:item:hide':
    case 'circle:circle:hide-item':
      return { type: 'hidden', ...at, circle: String(p.circle), item: String(p.item), hidden: p.hidden === true, was: p.was === true }
    case 'circle:feature:enable':
    case 'circle:circle:enable':
      return { type: 'enabled', ...at, circle: String(p.circle), feature: String(p.feature), enabled: p.enabled === true, was: p.was === true }
    case 'circle:circle:icon':
      return { type: 'iconed', ...at, circle: String(p.circle), icon: text(p.icon) }
    case 'circle:view:save':
      return {
        type: 'viewed', ...at, view: String(p.view), circle: String(p.circle), collection: String(p.collection), name: String(p.name),
        spec: p.spec, published: p.published === true,
      }
    case 'circle:circle:install':
      return { type: 'installed', ...at, feats: list(p.feats), was: list(p.was) }
    case 'circle:circle:retire':
      return { type: 'retired', ...at, feats: list(p.feats), was: list(p.was), day: entry.date }
  }
  const a = admits(entry)
  if (a && a.seat !== null && a.seat !== undefined) {
    return { type: 'seated', ...at, seat: Number(a.seat), circle: String(a.circle), member: String(a.member), role: null, day: entry.date }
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
// membership by its seating and a member's circle membership by an
// admission, each from the entry's day; an amendment from what it says the record was,
// keeping each term it carries none of; a seat ended on the entry's day,
// none where it names no seat there; and the layout made the listing an
// arrangement carries, its groups by the ids it gives, from the layout it
// says it was, knowing the features it says were installed, every
// circle's showing of a group and hiding of an item it leaves out
// dropped; a circle's row of a group shown, an item hidden or a feature
// enabled set as its entry says, where what it names is there; its icon
// set, where the circle is; a view saved by the id its entry carries; and
// the feats an install names installed, a retired one reinstated, and
// those a retire names retired on its day. As the folds do, it refuses
// an amendment or an arrangement of a record that is not there, or that
// was not what its entry says; a row, or the coop's installs, not what
// its entry says it was; and a view of no circle, or by an id taken.
export function evolve(s: Evolved, e: Event): Evolved {
  switch (e.type) {
    case 'rooted': {
      if ([...s.circles.values()].some((c) => c.assembly || c.id === e.circle)) {
        throw new Error(`circle: entry ${e.n} founds the root ${e.circle}, where evolve holds an assembly or a circle of that id already`)
      }
      const circles = new Map(s.circles).set(e.circle, { id: e.circle, name: e.name, assembly: true, purpose: e.purpose, procedure: e.procedure, icon: null })
      const members = new Map(s.members)
      for (const seat of e.seats) {
        members.set(seat.seat, { id: seat.seat, circle: e.circle, person: seat.member, role: null, since: e.day, until: null })
      }
      return { ...s, circles, members }
    }
    case 'created': {
      const circles = new Map(s.circles)
      circles.set(e.circle, { id: e.circle, name: e.name, assembly: false, purpose: e.purpose, procedure: 'consent', icon: null })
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
      const feats = new Set(items.map((i) => i.feat))
      return {
        ...s,
        groups: new Map(names.map((name, i) => [e.groups[i], { id: e.groups[i], name, position: i }])),
        features: new Map(items.map((i) => [i.feat, { feat: i.feat, group: e.groups[names.indexOf(i.group ?? '')], position: i.position }])),
        known: new Set(e.installed),
        shown: new Map([...s.shown].filter(([, r]) => e.groups.includes(r.group))),
        hidden: new Map([...s.hidden].filter(([, r]) => feats.has(r.feat))),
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
      return { ...s, tenures: new Map(s.tenures).set(e.seat, { id: e.seat, holder: e.member, role: e.role, circle: e.circle, held: null, since: e.day, until: null }) }
    case 'tenured':
      return {
        ...s,
        tenures: new Map(s.tenures).set(e.seat, { id: e.seat, holder: e.member, role: e.role, circle: e.circle, held: e.record, since: e.day, until: null }),
      }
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
    case 'shown': {
      const k = key(e.circle, e.group)
      was(e.n, `${e.circle} showing ${e.group}`, s.shown.has(k), e.was)
      const shown = new Map(s.shown)
      if (!e.shown) {
        shown.delete(k)
      } else if (s.circles.has(e.circle) && s.groups.has(e.group)) {
        shown.set(k, { circle: e.circle, group: e.group })
      }
      return { ...s, shown }
    }
    case 'hidden': {
      const k = key(e.circle, e.item)
      was(e.n, `${e.circle} hiding ${e.item}`, s.hidden.has(k), e.was)
      const hidden = new Map(s.hidden)
      if (!e.hidden) {
        hidden.delete(k)
      } else if (s.circles.has(e.circle) && s.features.has(e.item)) {
        hidden.set(k, { circle: e.circle, feat: e.item })
      }
      return { ...s, hidden }
    }
    case 'enabled': {
      const k = key(e.circle, e.feature)
      was(e.n, `${e.circle} enabling ${e.feature}`, s.enabled.has(k), e.was)
      const enabled = new Map(s.enabled)
      if (!e.enabled) {
        enabled.delete(k)
      } else if (s.circles.has(e.circle)) {
        enabled.set(k, { circle: e.circle, feat: e.feature })
      }
      return { ...s, enabled }
    }
    case 'iconed': {
      const c = s.circles.get(e.circle)
      return c ? { ...s, circles: new Map(s.circles).set(e.circle, { ...c, icon: e.icon }) } : s
    }
    case 'viewed': {
      if (!s.circles.has(e.circle)) {
        throw new Error(`circle: entry ${e.n} saves the view ${e.view} to ${e.circle}, which evolve has no circle of`)
      }
      if (s.views.has(e.view)) {
        throw new Error(`circle: entry ${e.n} saves the view ${e.view}, which evolve has already`)
      }
      const { view, circle, collection, name, spec, published } = e
      return { ...s, views: new Map(s.views).set(view, { id: view, circle, collection, name, spec, published }) }
    }
    case 'installed':
    case 'retired': {
      const live = [...s.installs.values()].filter((i) => i.retired === null).map((i) => i.feat).sort()
      const said = [...e.was].sort()
      if (live.join(',') !== said.join(',')) {
        throw new Error(`circle: entry ${e.n} says the coop had ${said.join(', ') || 'none'} installed before it, where evolve has ${live.join(', ') || 'none'}`)
      }
      const installs = new Map(s.installs)
      for (const feat of new Set(e.feats)) {
        const held = installs.get(feat)
        if (e.type === 'installed') {
          installs.set(feat, { feat, retired: null })
        } else if (held && held.retired === null) {
          installs.set(feat, { feat, retired: e.day })
        }
      }
      return { ...s, installs }
    }
  }
}

// Refuses an entry saying a circle's row, `what`, was other than evolve
// holds it, as the folds do.
function was(n: number, what: string, held: boolean, said: boolean): void {
  if (held !== said) {
    throw new Error(`circle: entry ${n} says that before it ${what} was ${said}, where evolve has the opposite`)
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
      id: String(r.id), name: String(r.name), assembly: Boolean(r.assembly), purpose: String(r.purpose), procedure: String(r.procedure), icon: text(r.icon),
    }])),
    roles: new Map(rows('circle.role').map((r) => [String(r.id), {
      id: String(r.id), circle: String(r.circle), name: String(r.name), duty: String(r.duty), holders: num(r.holders),
    }])),
    members: new Map(rows('circle.member').map((r) => [Number(r.id), {
      id: Number(r.id), circle: String(r.circle), person: text(r.person), role: text(r.role), since: text(r.since), until: text(r.until),
    }])),
    tenures: new Map(rows('circle.tenure').map((r) => [Number(r.id), {
      id: Number(r.id), holder: String(r.holder), role: String(r.role), circle: String(r.circle), held: text(r.held), since: text(r.since), until: text(r.until),
    }])),
    groups: new Map(rows('circle.feature_group').map((r) => [String(r.id), { id: String(r.id), name: String(r.name), position: Number(r.position) }])),
    features: new Map(rows('circle.feature').map((r) => [String(r.feat), { feat: String(r.feat), group: String(r.group), position: Number(r.position) }])),
    known: new Set(rows('circle.known').map((r) => String(r.feat))),
    shown: new Map(rows('circle.shown').map((r) => [key(String(r.circle), String(r.group)), { circle: String(r.circle), group: String(r.group) }])),
    hidden: new Map(rows('circle.hidden').map((r) => [key(String(r.circle), String(r.feat)), { circle: String(r.circle), feat: String(r.feat) }])),
    enabled: new Map(rows('circle.enabled_feature').map((r) => [key(String(r.circle), String(r.feat)), { circle: String(r.circle), feat: String(r.feat) }])),
    installs: new Map(rows('circle.installed_feat').map((r) => [String(r.feat), { feat: String(r.feat), retired: text(r.retired) }])),
    views: new Map(rows('circle.view').map((r) => [String(r.id), {
      id: String(r.id), circle: String(r.circle), collection: String(r.collection), name: String(r.name),
      spec: typeof r.spec === 'string' ? JSON.parse(r.spec) : r.spec, published: Boolean(r.published),
    }])),
  }
}

// A state holding nothing.
export const none = (): Evolved => ({
  circles: new Map(), roles: new Map(), members: new Map(), tenures: new Map(), groups: new Map(), features: new Map(), known: new Set(),
  shown: new Map(), hidden: new Map(), enabled: new Map(), installs: new Map(), views: new Map(),
})

// The state a log's settled entries make, in order: from the state its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it, the
// members an admission seats among them (`admits`), what a founding made
// beside its root (`beside`), the tenures another slice's write
// seated and ended for a record (`holds`), and the circle memberships
// another slice's write made and ended (`joins`). An admission's entry
// is another slice's, stamped with that slice's versions alone, since a
// feat registers versions for its own ops only: the seat circle reads
// from it by its own keys is made at its latest, as an `erased` a
// replay makes from an erasure is.
export function replay(entries: Iterable<Entry>, admits: Admits = () => null, holds: Holds = () => null, joins: Joins = () => null): Evolved {
  let state = none()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, admits)
    if (was) {
      const from = entry.op.startsWith('circle:') ? written(entry, was.type) : versions[was.type]
      state = evolve(state, upcast<Event>(versions, upcasters, was, from))
    }
    for (const e of beside(entry)) {
      state = evolve(state, e)
    }
    if (!entry.op.startsWith('circle:')) {
      for (const e of tenured(entry, holds)) {
        state = evolve(state, e)
      }
      for (const e of membered(entry, joins)) {
        state = evolve(state, e)
      }
    }
  }
  return state
}

