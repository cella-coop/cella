import { randomBytes } from 'node:crypto'
import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Amend, Amended, Arrange, Arranged, Create, Created, Enable, Enabled, Hidden, Hide, Icon, Iconed, Install, Installed, Kept, Retire, Retired, Saving, Show, Shown, Terms } from '../../shared/models/circle.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Asked = { atomic?: boolean }

// A call of items, one write each, of the op they name, the atomic its
// label declares (architecture.md, "Plural calls"); `none` where the
// call holds no item. A layout command's items all cite a motion, its op
// the motion's, or none does, its op the holder's at once; a call holding
// both is no call of one op, which `call` throws.
export function calling<T>(none: Action, writes: Write<T>[], deps: Deps, o: Asked): Promise<Called<T>> {
  const op = (writes[0]?.op ?? none) as Action
  return call(deps, op, atomic(actions[op], o.atomic), writes)
}

// Each handler reaches the database only through the Circles port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

// A write named for its verb in -ing, as `amending`, is the write itself,
// which a graft may extend in its transaction, as membership-motion keeps
// what a change its motion carried out replaced; the verb writes it.

// Creates a circle, citing the motion that creates it: beside every other
// and inside none, deciding by consent until a motion changes it. It
// issues the circle its own copy of the default bundle in force on the
// verdict date (`circle.furnish`), which its members and its roles hold
// there from that day with no further motion, and its entry names the
// bundle and carries each copy with the template it was copied from.
const creating = (input: Create, open: Open): Write<Created> => ({
  op: 'circle:circle:create' satisfies Action,
  request: input,
  state: async (tx) => ({ circle: input.id, ...(await open(tx).create(input)) }),
  payload: (v) => ({ circle: v.circle, name: input.name, purpose: input.purpose, bundle: v.bundle, copies: v.copies, motion: input.motion }),
})

// Creates a circle an item, a call of them.
export function create(items: readonly Create[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Created>> {
  return calling('circle:circle:create', items.map((i) => creating(i, open)), deps, o)
}

const terms = ['name', 'purpose', 'procedure'] as const

// Amends a circle, citing the motion that changes it: its name, its
// purpose or its procedure from the verdict date, its id never. Its
// entry carries each term it changed and what it was.
export function amending(input: Amend, open: Open): Write<Amended> {
  const given: Terms = Object.fromEntries(terms.filter((t) => input[t] !== undefined && input[t] !== null).map((t) => [t, input[t]]))
  return {
    op: 'circle:circle:amend' satisfies Action,
    request: input,
    state: async (tx) => ({ circle: input.circle, was: await open(tx).amend(input.circle, given) }),
    payload: (v) => ({ circle: v.circle, ...given, was: v.was, motion: input.motion }),
  }
}

// Amends a circle an item, a call of them.
export function amend(items: readonly Amend[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Amended>> {
  return calling('circle:circle:amend', items.map((i) => amending(i, open)), deps, o)
}

// Arranges the coop's layout of features at its root, replaced by the
// listing given: citing the motion that arranges it,
// `circle:circle:arrange`, or, citing none, at once by the actor's own
// power over the root, `circle:feature:arrange`. It takes the root's lock
// first, so the layout it reads after is the newest. A listing
// `circle.listing_flaw` refuses lays nothing, for the guard to refuse it
// in its words. Each group keeps its id where the listing keeps or
// renames it (`circle.grouped`). Its entry carries the listing, the ids
// of its groups in order, the layout it replaced, as `circle.layout`
// spells it, and the features installed as it is arranged, which the
// layout then knows, so none waits in the default group, and those that
// waited there before it; so a motion's and a holder's fold alike.
export function arranging(input: Arrange, open: Open): Write<Arranged> {
  return {
    op: (input.motion ? 'circle:circle:arrange' : 'circle:feature:arrange') satisfies Action,
    request: input,
    state: async (tx) => ({ circle: input.circle, ...(await open(tx).arrange(input.circle, input.features)) }),
    payload: (v) => ({ circle: v.circle, features: input.features, groups: v.groups, was: v.was, installed: v.installed, waiting: v.waiting, ...(input.motion ? { motion: input.motion } : {}) }),
  }
}

// Arranges the layout once an item, a call of them.
export function arrange(items: readonly Arrange[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Arranged>> {
  return calling('circle:feature:arrange', items.map((i) => arranging(i, open)), deps, o)
}

// Shows a group of the layout in a circle, or stops: citing the motion
// that does, `circle:circle:show`, or, citing none, at once by the
// actor's own power over the circle, `circle:group:show`. One row: it
// takes the circle's lock, before its submit takes the log's head as every
// write does (`hold`), reads whether the circle showed the group,
// `was`, and sets it, so its entry carries the row and what it was, and
// two writes of one row are ordered.
export function showing(input: Show, open: Open): Write<Shown> {
  return {
    op: (input.motion ? 'circle:circle:show' : 'circle:group:show') satisfies Action,
    request: input,
    state: async (tx) => ({ ...input, was: await open(tx).show(input) }),
    payload: (v) => ({ circle: v.circle, group: v.group, shown: v.shown, was: v.was, ...(v.motion ? { motion: v.motion } : {}) }),
  }
}

// Sets a group shown or not, one row an item, a call of them.
export function show(items: readonly Show[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Shown>> {
  return calling('circle:group:show', items.map((i) => showing(i, open)), deps, o)
}

// Hides a menu item of the layout in a circle, or stops, display alone:
// citing the motion that does, `circle:circle:hide-item`, or, citing
// none, at once, `circle:item:hide`, its row and what it was ordered as
// a group's is.
export function hiding(input: Hide, open: Open): Write<Hidden> {
  return {
    op: (input.motion ? 'circle:circle:hide-item' : 'circle:item:hide') satisfies Action,
    request: input,
    state: async (tx) => ({ ...input, was: await open(tx).hide(input) }),
    payload: (v) => ({ circle: v.circle, item: v.item, hidden: v.hidden, was: v.was, ...(v.motion ? { motion: v.motion } : {}) }),
  }
}

// Sets a menu item hidden or not, one row an item, a call of them.
export function hide(items: readonly Hide[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Hidden>> {
  return calling('circle:item:hide', items.map((i) => hiding(i, open)), deps, o)
}

// Enables a feature in a circle, or stops: its own setting, apart from
// what it shows, which the guard of enabling reads; citing the motion
// that does, `circle:circle:enable`, or, citing none, at once,
// `circle:feature:enable`, its row and what it was ordered as a group's
// is.
export function enabling(input: Enable, open: Open): Write<Enabled> {
  return {
    op: (input.motion ? 'circle:circle:enable' : 'circle:feature:enable') satisfies Action,
    request: input,
    state: async (tx) => ({ ...input, was: await open(tx).enable(input) }),
    payload: (v) => ({ circle: v.circle, feature: v.feature, enabled: v.enabled, was: v.was, ...(v.motion ? { motion: v.motion } : {}) }),
  }
}

// Sets a feature enabled or not, one row an item, a call of them.
export function enable(items: readonly Enable[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Enabled>> {
  return calling('circle:feature:enable', items.map((i) => enabling(i, open)), deps, o)
}

// Installs feats, or whole categories, in the coop, by the motion it
// cites: those the names name not installed yet, read with those
// installed before it in the write's transaction, which its entry
// carries; ordered, as an install changes what every later write of the
// layout judges installed. Its guards judge the names
// (`circle.installs`) and that the motion carries them.
const installing = (input: Install, open: Open): Write<Installed> => ({
  op: 'circle:circle:install' satisfies Action,
  request: input,
  state: async (tx) => ({ ...input, ...(await open(tx).install(input.names)) }),
  payload: (v) => ({ names: v.names, feats: v.feats, was: v.was, motion: v.motion }),
})

// Installs the names an item gives, a call of them.
export function install(items: readonly Install[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Installed>> {
  return calling('circle:circle:install', items.map((i) => installing(i, open)), deps, o)
}

// Retires feats, or whole categories, in the coop, by the motion it
// cites: those the names name installed and not retired, read with those
// installed before it and the grafts joining them in the write's
// transaction, which its entry carries, each kept with the write's day;
// ordered, as an install is. Its guards judge the names
// (`circle.retires`) and that the motion carries them.
const retiring = (input: Retire, open: Open): Write<Retired> => ({
  op: 'circle:circle:retire' satisfies Action,
  request: input,
  state: async (tx) => ({ ...input, ...(await open(tx).retire(input.names)) }),
  payload: (v) => ({ names: v.names, feats: v.feats, grafts: v.grafts, was: v.was, motion: v.motion }),
})

// Retires the names an item gives, a call of them.
export function retire(items: readonly Retire[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Retired>> {
  return calling('circle:circle:retire', items.map((i) => retiring(i, open)), deps, o)
}

// Sets or clears a circle's own icon, a cosmetic setting apart from its
// name, purpose, procedure and features, at once by a holder of
// `arrange-features` over it: the last write wins. A call of several
// sets each circle's its guards let stand.
const iconing = (input: Icon, open: Open): Write<Iconed> => ({
  op: 'circle:circle:icon' satisfies Action,
  request: input,
  state: async (tx) => {
    if (!(await open(tx).icon(input.circle, input.icon))) {
      throw refusal(`no circle ${input.circle}`)
    }
    return { circle: input.circle, icon: input.icon }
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
// its own submit (`show`, `hide`, `enable`, `arrange` take one circle the same way).
export async function hold(db: Db, circles: string[], open: Open): Promise<void> {
  await open(db).hold(circles)
}

// Saves a view of a collection to a circle, at once by a holder of
// `arrange-features` over it, published to the coop or not: a new view
// of its own id each time, never another changed. A spec that is no
// object is saved as no row, since the table holds only objects, and its
// entry carries it as given, for `circle.viewed` to refuse in words
// rather than the table's check in its own. A call of several saves each
// view its guards let stand.
const viewing = (input: Saving, open: Open): Write<Kept> => ({
  op: 'circle:view:save' satisfies Action,
  request: input,
  state: async (tx) => {
    const id = randomBytes(8).toString('hex')
    await open(tx).keep(id, input)
    return { view: id, ...input } as Kept
  },
  payload: (v) => ({ ...v }),
})

export function saveView(items: readonly Saving[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Kept>> {
  return calling('circle:view:save', items.map((i) => viewing(i, open)), deps, o)
}
