import { randomBytes } from 'node:crypto'
import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Amend, Amended, Arrange, Arranged, Create, Created, Enable, Enabled, Hidden, Hide, Icon, Iconed, Install, Installed, Kept, Retire, Retired, Saving, Show, Shown, Terms } from '../../shared/models/circle.ts'
import { key, type Evolved } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { appending, typed } from './evolving.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// A call of items, one write each, of the op they name, the atomic its
// label declares (architecture/record-changes.md, "Plural calls"); `none` where the
// call holds no item. A layout command's items all cite a motion, its op
// the motion's, or none does, its op the holder's at once; a call holding
// both is no call of one op, which `call` throws.
export function calling<T, L = void>(none: Command, writes: Write<T, L>[], deps: Deps, o: Asked): Promise<Called<T>> {
  const op = (writes[0]?.op ?? none) as Command
  return call(deps, op, atomic(actions[op], o.atomic), writes)
}

// Each handler reaches the database only through the Circles port, which
// `open` opens on the reader's connection for a load and on the write's
// transaction for the rest; the api hands it the pg driver. Each loads
// what its command names, evolves it by the command's event, judges it
// and appends it (`appending`). A circle or a role the command names is
// loaded first as its reader reads it, one they cannot read refused as
// one not there, in the same words, so a refusal never tells that it
// exists.

// A circle as its reader loads it, before the write's transaction: one not
// there, or one they cannot read, refused in the words given.
const seen = (circle: string, open: Open, fix?: string) => async (db: Db): Promise<Evolved> => {
  const held = await open(db).load(circle)
  if (!held) {
    throw refusal(`no circle ${circle}`, fix)
  }
  return held
}

// A write named for its verb in -ing, as `amending`, is the write itself,
// which a graft may extend in its transaction, as membership-motion keeps
// what a change its motion carried out replaced; the verb writes it.

// Creates a circle, citing the motion that creates it: beside every other
// and inside none, deciding by consent until a motion changes it. Evolved
// from none, its append inserts it, an id a circle holds refused at the
// load. It then issues the circle its own copy of the default bundle in
// force on the verdict date (`circle.furnish`), which its members and its
// roles hold there from that day with no further motion, and its entry
// names the bundle and carries each copy with the template it was copied
// from: mandates, which circle's evolve leaves out.
const creating = (input: Create, open: Open): Write<Created> => {
  const payload = (v: Omit<Created, 'circle'>) => ({ circle: input.id, name: input.name, purpose: input.purpose, bundle: v.bundle, copies: v.copies, motion: input.motion })
  return {
    op: 'circle:circle:create' satisfies Command,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { held, by } = await port.circle(input.id, false)
      if (held.circles.has(input.id)) {
        throw refusal(`a circle ${input.id} is there already`, 'Create a circle of another id.')
      }
      await appending(port, 'circle:circle:create', payload({ bundle: [], copies: [] }), held, by, `the ${input.id} circle`)
      return { circle: input.id, ...(await port.furnish(input.id)) }
    },
    payload: (v) => payload(v),
  }
}

// Creates a circle an item, a call of them.
export function create(items: readonly Create[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Created>> {
  return calling('circle:circle:create', items.map((i) => creating(i, open)), deps, o)
}

const terms = ['name', 'purpose', 'procedure'] as const

// Amends a circle, citing the motion that changes it: its name, its
// purpose or its procedure from the verdict date, its id never. It loads
// the circle as its reader reads it, an amendment of none, or of one they
// cannot read, refused there in the same words; then again on the write's
// transaction, held against every other write of it; its entry carries
// each term it changed and what it was as loaded there, and its append
// writes only where its terms are still so.
export function amending(input: Amend, open: Open): Write<Amended, Evolved> {
  const given: Terms = Object.fromEntries(terms.filter((t) => input[t] !== undefined && input[t] !== null).map((t) => [t, input[t]]))
  const payload = (was: Terms) => ({ circle: input.circle, ...given, was, motion: input.motion })
  return {
    op: 'circle:circle:amend' satisfies Command,
    request: input,
    load: seen(input.circle, open, 'Amend a circle there is.'),
    state: async (tx) => {
      const port = open(tx)
      const { held, by } = await port.circle(input.circle, true)
      const c = held.circles.get(input.circle)
      if (!c) {
        throw refusal(`no circle ${input.circle}`, 'Amend a circle there is.')
      }
      const was: Terms = Object.fromEntries(Object.keys(given).map((t) => [t, c[t as keyof Terms] ?? null]))
      await appending(port, 'circle:circle:amend', payload(was), held, by, `the ${input.circle} circle`)
      return { circle: input.circle, was }
    },
    payload: (v) => payload(v.was),
  }
}

// Amends a circle an item, a call of them.
export function amend(items: readonly Amend[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Amended>> {
  return calling('circle:circle:amend', items.map((i) => amending(i, open)), deps, o)
}

// Arranges the coop's layout of features at its root, replaced by the
// listing given: citing the motion that arranges it,
// `circle:circle:arrange`, or, citing none, at once by the actor's own
// power over the root, `circle:feature:arrange`. It loads the layout
// under the root's lock, so the layout it reads is the newest, evolves
// it into the listing, its groups by the ids they keep
// (`circle.grouped`), and appends it. A listing `circle.listing_flaw`
// refuses, or a circle that is no root, lays nothing, for the guard to
// refuse it in its words. Its entry carries the listing, the ids of its
// groups in order, the layout it replaced, as `circle.layout` spells it,
// and the features installed as it is arranged, which the layout then
// knows, so none waits in the default group, and those that waited there
// before it; so a motion's and a holder's fold alike.
export function arranging(input: Arrange, open: Open): Write<Arranged> {
  const op = (input.motion ? 'circle:circle:arrange' : 'circle:feature:arrange') satisfies Command
  const payload = (v: Arranged) => ({ circle: v.circle, features: input.features, groups: v.groups, was: v.was, installed: v.installed, waiting: v.waiting, ...(input.motion ? { motion: input.motion } : {}) })
  return {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const laid = await port.layout(input.circle, input.features)
      if (!laid) {
        return { circle: input.circle, groups: [], was: '', installed: [], waiting: [] }
      }
      const { held, by, was, installed, waiting, flaw } = laid
      const v = { circle: input.circle, groups: flaw ? [] : laid.groups, was, installed, waiting }
      if (!flaw) {
        await appending(port, op, payload(v), held, by, 'the coop\'s layout')
      }
      return v
    },
    payload,
  }
}

// Arranges the layout once an item, a call of them.
export function arrange(items: readonly Arrange[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Arranged>> {
  return calling('circle:feature:arrange', items.map((i) => arranging(i, open)), deps, o)
}

// What a rule of a circle's row reads: the payload's two booleans, each
// with its JSON type, and whether the circle holds the row, as evolve
// leaves it.
const rowed = (set: unknown, was: unknown, field: string, held: boolean) => ({
  [`${field}Type`]: typed(set), wasType: typed(was), [field]: set, was, held,
})

// Shows a group of the layout in a circle, or stops: citing the motion
// that does, `circle:circle:show`, or, citing none, at once by the
// actor's own power over the circle, `circle:group:show`. One row: it
// loads the row under the circle's lock, before its submit takes the
// log's head as every write does (`hold`), and the group with it, which
// an arrangement may not drop meanwhile; its entry carries whether the
// circle showed the group, `was`, as loaded, and two writes of one row
// are ordered. Where the circle or the group is none it appends nothing,
// for the guard to refuse it in its words (`circle.row_flaw`).
export function showing(input: Show, open: Open): Write<Shown> {
  const op = (input.motion ? 'circle:circle:show' : 'circle:group:show') satisfies Command
  const k = key(input.circle, input.group)
  return {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { held, by } = await port.row('shown', input.circle, input.group)
      const v = { ...input, was: held.shown.has(k) }
      if (held.circles.has(input.circle) && held.groups.has(input.group)) {
        await appending(port, op, shownPayload(v), held, by, `the ${input.group} group of ${input.circle}`, (s) => rowed(input.shown, v.was, 'shown', s.shown.has(k)))
      }
      return v
    },
    payload: shownPayload,
  }
}

const shownPayload = (v: Shown) => ({ circle: v.circle, group: v.group, shown: v.shown, was: v.was, ...(v.motion ? { motion: v.motion } : {}) })

// Sets a group shown or not, one row an item, a call of them.
export function show(items: readonly Show[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Shown>> {
  return calling('circle:group:show', items.map((i) => showing(i, open)), deps, o)
}

// Hides a menu item of the layout in a circle, or stops, display alone:
// citing the motion that does, `circle:circle:hide-item`, or, citing
// none, at once, `circle:item:hide`, its row loaded and appended as a
// group's is, where the circle and the item are (`circle.item_flaw`).
export function hiding(input: Hide, open: Open): Write<Hidden> {
  const op = (input.motion ? 'circle:circle:hide-item' : 'circle:item:hide') satisfies Command
  const k = key(input.circle, input.item)
  return {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { held, by } = await port.row('hidden', input.circle, input.item)
      const v = { ...input, was: held.hidden.has(k) }
      if (held.circles.has(input.circle) && held.features.has(input.item)) {
        await appending(port, op, hiddenPayload(v), held, by, `the ${input.item} item of ${input.circle}`, (s) => rowed(input.hidden, v.was, 'hidden', s.hidden.has(k)))
      }
      return v
    },
    payload: hiddenPayload,
  }
}

const hiddenPayload = (v: Hidden) => ({ circle: v.circle, item: v.item, hidden: v.hidden, was: v.was, ...(v.motion ? { motion: v.motion } : {}) })

// Sets a menu item hidden or not, one row an item, a call of them.
export function hide(items: readonly Hide[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Hidden>> {
  return calling('circle:item:hide', items.map((i) => hiding(i, open)), deps, o)
}

// Enables a feature in a circle, or stops: its own setting, apart from
// what it shows, which the guard of enabling reads; citing the motion
// that does, `circle:circle:enable`, or, citing none, at once,
// `circle:feature:enable`, its row loaded and appended as a group's is,
// where the circle is (`circle.enable_flaw`).
export function enabling(input: Enable, open: Open): Write<Enabled> {
  const op = (input.motion ? 'circle:circle:enable' : 'circle:feature:enable') satisfies Command
  const k = key(input.circle, input.feature)
  return {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { held, by } = await port.row('enabled', input.circle, input.feature)
      const v = { ...input, was: held.enabled.has(k) }
      if (held.circles.has(input.circle)) {
        await appending(port, op, enabledPayload(v), held, by, `${input.feature} in ${input.circle}`, (s) => rowed(input.enabled, v.was, 'enabled', s.enabled.has(k)))
      }
      return v
    },
    payload: enabledPayload,
  }
}

const enabledPayload = (v: Enabled) => ({ circle: v.circle, feature: v.feature, enabled: v.enabled, was: v.was, ...(v.motion ? { motion: v.motion } : {}) })

// Sets a feature enabled or not, one row an item, a call of them.
export function enable(items: readonly Enable[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Enabled>> {
  return calling('circle:feature:enable', items.map((i) => enabling(i, open)), deps, o)
}

// What an install's or a retire's rules read: the JSON types of the
// lists its payload carries.
const listed = (p: Record<string, unknown>) => ({ featsType: typed(p.feats), graftsType: typed(p.grafts), wasType: typed(p.was) })

// The feats installed and not retired, in the order of their names.
const live = (s: Evolved) => [...s.installs.values()].filter((i) => i.retired === null).map((i) => i.feat).sort()

// Installs feats, or whole categories, in the coop, by the motion it
// cites: it loads the coop's installs, its feats those the names name
// not installed yet, a retired one reinstated, which its entry carries
// with those installed before it as loaded; ordered, as an install
// changes what every later write of the layout judges installed, and
// appended only where each install is still as loaded. Its guards judge
// the names (`circle.installs`) and that the motion carries them.
const installing = (input: Install, open: Open): Write<Installed> => {
  const payload = (v: Installed) => ({ names: v.names, feats: v.feats, was: v.was, motion: v.motion })
  return {
    op: 'circle:circle:install' satisfies Command,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { held, named, by } = await port.installs(input.names)
      const was = live(held)
      const v = { ...input, feats: named.filter((f) => !was.includes(f)), was }
      await appending(port, 'circle:circle:install', payload(v), held, by, 'the coop\'s installs', () => listed(payload(v)))
      return v
    },
    payload,
  }
}

// Installs the names an item gives, a call of them.
export function install(items: readonly Install[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Installed>> {
  return calling('circle:circle:install', items.map((i) => installing(i, open)), deps, o)
}

// Retires feats, or whole categories, in the coop, by the motion it
// cites: it loads the coop's installs, its feats those the names name
// installed and not retired, which its entry carries with the grafts
// joining them and those installed before it as loaded, each kept with
// the write's day; ordered and appended as an install is. Its guards
// judge the names (`circle.retires`) and that the motion carries them.
const retiring = (input: Retire, open: Open): Write<Retired> => {
  const payload = (v: Retired) => ({ names: v.names, feats: v.feats, grafts: v.grafts, was: v.was, motion: v.motion })
  return {
    op: 'circle:circle:retire' satisfies Command,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { held, named, grafts, by } = await port.installs(input.names)
      const was = live(held)
      const v = { ...input, feats: named.filter((f) => was.includes(f)), grafts, was }
      await appending(port, 'circle:circle:retire', payload(v), held, by, 'the coop\'s installs', () => listed(payload(v)))
      return v
    },
    payload,
  }
}

// Retires the names an item gives, a call of them.
export function retire(items: readonly Retire[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Retired>> {
  return calling('circle:circle:retire', items.map((i) => retiring(i, open)), deps, o)
}

// Sets or clears a circle's own icon, a cosmetic setting apart from its
// name, purpose, procedure and features, at once by a holder of
// `arrange-features` over it: it loads the circle as its reader reads it,
// one there is not, or one they cannot read, refused there in the same
// words, then again on the write's transaction, and appends its icon, the
// last write winning. A call of several sets each circle's its guards let
// stand.
const iconing = (input: Icon, open: Open): Write<Iconed, Evolved> => ({
  op: 'circle:circle:icon' satisfies Command,
  request: input,
  load: seen(input.circle, open),
  state: async (tx) => {
    const port = open(tx)
    const { held, by } = await port.circle(input.circle, false)
    if (!held.circles.has(input.circle)) {
      throw refusal(`no circle ${input.circle}`)
    }
    const v = { circle: input.circle, icon: input.icon }
    await appending(port, 'circle:circle:icon', v, held, by, `the ${input.circle} circle`)
    return v
  },
  payload: (v) => ({ ...v }),
})

export function icon(items: readonly Icon[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Iconed>> {
  return calling('circle:circle:icon', items.map((i) => iconing(i, open)), deps, o)
}

// Holds the circles named, in their ids' order, as a write about to touch
// them takes them: before its submit takes the log's head, so every write
// takes the circles first and the head after. A close calls it for the
// circles its motion's actions name, since its effects write them after
// its own submit (`show`, `hide`, `enable`, `arrange` take one circle the
// same way).
export async function hold(db: Db, circles: string[], open: Open): Promise<void> {
  await open(db).hold(circles)
}

// Saves a view of a collection to a circle, at once by a holder of
// `arrange-features` over it, published to the coop or not: a new view
// of its own id each time, never another changed. It loads the circle
// and appends the view evolve made, a spec that is no object refused by
// circle's rules before it; to a circle there is not, it appends nothing,
// for the guard to refuse it in its words (`circle.viewed`). A call of
// several saves each view its guards let stand.
const viewing = (input: Saving, open: Open): Write<Kept> => ({
  op: 'circle:view:save' satisfies Command,
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const v = { view: randomBytes(8).toString('hex'), ...input } as Kept
    const { held, by } = await port.circle(input.circle, false)
    if (held.circles.has(input.circle)) {
      await appending(port, 'circle:view:save', { ...v }, held, by, `the view ${v.view}`, (s) => ({
        circle: s.circles.has(input.circle) ? input.circle : null, named: input.circle, specType: typed(input.spec), publishedType: typed(input.published),
      }))
    }
    return v
  },
  payload: (v) => ({ ...v }),
})

export function saveView(items: readonly Saving[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Kept>> {
  return calling('circle:view:save', items.map((i) => viewing(i, open)), deps, o)
}
