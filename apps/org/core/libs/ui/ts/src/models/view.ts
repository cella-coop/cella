import type { Component, Snippet } from 'svelte'
import type { Look, Preset, Shift } from './query.ts'
import type { Option } from './select.ts'
import type { Lifecycle } from './status.ts'
import { listed, spell } from './arrange.ts'
import { Handle, mint, minted } from './handle.ts'

// The client side of a slice: what a feat's collections look like, and
// what a graft adds to the collections of the feats it joins. Views and
// pages are configuration over the one collection component and the one
// detail view; blocks are the components a detail view composes.

// Where the sidebar puts a collection that is not a feature's: `home`,
// what waits on the acting member, always shown; and `platform`,
// Settings, a sidebar of its own, its collections under Personal, the
// member's own, or Organization, the coop's, as each names its
// `subgroup`. A collection that names neither is its feat's, in the
// sidebar where the circle the member is in enabled that feature.
export type Group = 'home' | 'platform'

// A `person` is an address, shown as the person's chip: their name, the
// address on hover, after the icon of the collection of people; a `circle`
// is a circle's id, shown as its name. A `status` is a state of the
// lifecycle its feat declares (`states`), drawn as a `badge` whose glyph
// and tone its category gives.
export type Kind = 'text' | 'title' | 'mono' | 'money' | 'date' | 'number' | 'badge' | 'status' | 'priority' | 'boolean' | 'person' | 'circle' | 'percent' | 'hours'

// Whether a kind is a state's, drawn as its pill: a `badge` or a `status`.
export const stated = (kind?: Kind): boolean => kind === 'badge' || kind === 'status'

// Whether a field's values are a closed set the code declares, a state's,
// a priority's or a boolean's, rather than an open one the data holds (a
// circle, a person, a record, free text): a handful of values can each own
// a colour, so only a closed set's group headers wear one.
export const closed = (kind: Kind = 'text', record?: string): boolean => !record && (stated(kind) || kind === 'priority' || kind === 'boolean')

export type Tone = 'neutral' | 'accent' | 'positive' | 'negative' | 'warning' | 'failed'

// A column of a collection. In the list view `role` places it: the title,
// the line under it, or the trailing meta; `hidden` keeps it to the table.
export interface Column<R = any> {
  key: string
  label: string
  kind?: Kind
  value: (row: R) => unknown
  tone?: (row: R) => Tone
  // A `status`'s lifecycle, which gives each value its tone, its glyph
  // and its place.
  states?: Lifecycle
  role?: 'title' | 'sub' | 'meta' | 'hidden'
  // A money column's currency: its rows' own, read from each, or one
  // they share; where it names none, the currency its row names, else the
  // table's document's (`currencyIn`).
  currency?: string | ((row: R) => string | undefined)
  // The collection whose record the value names, as a task's assignee
  // names one of `people`: the value wears that collection's icon.
  record?: string
  // The collection whose record's id the value is, as a task's project's
  // id: that record's page jumps by it to the rows naming it. A person
  // column's address names one of `people`, a circle column's id one of
  // `circles`, with no `of`.
  of?: string
}

// How a property is changed, in the popover its row opens: `pick` among
// options, one or many (searchable, each with its icon, dot or avatar),
// `icon` from the curated grid, `date` on a calendar, `text` typed. The
// choice goes through the named `write`, as the field `field` (many
// comma-separated) beside any `extra` fields, the record being the
// page's own, as a form posts it.
export interface Edit {
  kind: 'pick' | 'icon' | 'date' | 'text'
  write: string
  field: string
  // What it holds now: an option's value, the values chosen, an icon's
  // slug, a day, the text.
  current?: string | string[] | null
  options?: Option[]
  multi?: boolean
  // The choice that clears it, for a single pick.
  none?: string
  number?: boolean
  extra?: [string, string][]
  // Where a choice is another write than `write`, by the choice's value: a
  // task's status moves, but done is a completion.
  writes?: Record<string, string>
  // What a typed value is asked in, as its placeholder: euros for a sum.
  hint?: string
}

// What an edit holds now, as one string: the values chosen joined, or
// what was typed, empty for none. Compared before and after a reload, it
// says whether the field moved under a kept draft meanwhile.
export const editValue = (e: Edit): string => (Array.isArray(e.current) ? e.current.join(', ') : (e.current ?? ''))

// A value as an edit posts it, said as `editValue` says what it holds: a
// multiple choice posted joined by commas reads joined by comma and space.
export const spoken = (e: Edit, value: string): string => (e.multi ? value.split(',').map((v) => v.trim()).filter(Boolean).join(', ') : value)

// A property as a write under way would leave it, `value` as its edit
// posts it, drawn at once while the write waits: the people chosen, a
// lifecycle's state as it is, other choices by their labels, a day or
// what was typed as it is, and its edit holding it.
export function intended(p: Prop, e: Edit, value: string): Prop {
  const chosen = value.split(',').filter(Boolean)
  // Its editor opens on the value intended too, so a choice made next
  // builds on it.
  const edit: Edit = { ...e, current: e.multi ? chosen : value }
  // An icon is drawn from its record, not its slug: its row keeps the
  // icon in force until the page reads the new one.
  if (e.kind === 'icon') {
    return { ...p, edit }
  }
  if (p.people) {
    return { ...p, people: chosen, edit }
  }
  if (e.kind === 'pick' && !p.states) {
    return { ...p, value: chosen.map((v) => e.options?.find((o) => o.value === v)?.label ?? v).join(', '), edit }
  }
  return { ...p, value, edit }
}

// A property whose edit is a slice's own: a block drawn in its popover,
// given its data, closing it through `close`.
export interface Editor<D = any> {
  block: Component<{ data: D; close: () => void }>
  data: D
}

// A row in the drawer's Properties: an icon and a value, its `label` on
// hover and for a screen reader, drawn beside the value only where the
// value cannot say what it is (a figure, a count, a phrase). One with no
// value is not listed, but offered under Add property where it can be
// `edit`ed; one whose `href` is a record's, `/<collection>/<id>`, wears
// that collection's icon.
export interface Prop {
  label: string
  value: unknown
  kind?: Kind
  // An amount's currency, its record's or document's; a money figure or
  // property names it, the base by name where it is base-only.
  currency?: string
  tone?: Tone
  states?: Lifecycle
  href?: string
  // A glyph of its own, in the ink seeded by `ink`, as a record's icon.
  icon?: Component<any>
  ink?: string
  // Several people, by address, as a row of avatars, instead of a value;
  // the first leads.
  people?: string[]
  edit?: Edit | Editor
  // The field's own icon, leading its row, where it and the value say
  // what the field is without its name, as an envelope before an email:
  // the row is then drawn bare, its name on hover alone.
  glyph?: Component<any>
  // A quiet word or two set before its value in the drawer, so the row
  // says what it is with no name shown: "closes" before a day, "quorum"
  // before "half the seats". A day without one leads with its name.
  lead?: string
  // The section it sits under, by its heading; without one, its kind
  // places it: a sum or a count under Figures, a day under Dates, the
  // rest under Properties.
  group?: string
}

// A line of the drawer's Related: a record it links to, or a jump to the
// collection `collection` names, filtered to the rows that name the
// record, wearing that collection's icon and `count`, how many of them
// the reader sees. A record of Linked from the reader does not read has
// no `href`: Restricted, linking nowhere.
export interface Link {
  label: string
  sub?: string
  href?: string
  collection?: string
  count?: number
}

export interface Event {
  at: string
  text: string
  // Who did it, by address, shown as their chip.
  who?: string
  // What a comment says, under its line.
  body?: string
}

// A thing of one slice drawn inside another's item outside its body, as a
// document a motion's message links: the slice that knows the kind of
// thing draws it by its `ref`, from its own data on the item. A graft
// declares it on the page of the feat it extends. A body's embeds go
// through core's embed socket instead (`EmbedPlug`, `Embedding`).
export interface Embed<E = any> {
  label: string
  block: Component<{ ref: string; data: E }>
}

// The embeds a page's blocks may draw, by kind, each with its slice's
// data on the item.
export type Embeds = Record<string, { embed: Embed; data: unknown }>

// A feat's plug into core's one embed socket, on its own collection's
// page: the word its records are offered by in the slash menu, and the
// block drawing one from its collection's read of one item, as the
// reader reads it; with no block, core draws its card, its title
// linking to its page. A graft offers none (architecture/shells.md, "Embeds").
export interface EmbedPlug<T = any> {
  label: string
  block?: Component<{ ref: string; item: T }>
}

// A Ref as its reader resolves it, through its collection's read of one
// item: its title, its page and what that read gives, or Restricted,
// which says nothing more of it.
export type Resolved = { title: string; href: string; item: unknown } | { restricted: true }

// Core's embed socket, which the web shell sets for every body on a
// page: the plugs the slash menu offers, each kind once; a kind's plug,
// none where no feat offers it; a Ref resolved as the reader, undefined
// until it is; the records a kind's picker offers, none until read; and
// a picker opening, which reads them again where they are stale.
export interface Embedding {
  offered: { kind: string; label: string }[]
  plug(kind: string): EmbedPlug | undefined
  resolve(kind: string, id: string): Resolved | undefined
  choices(kind: string): { ref: string; label: string }[]
  opened(kind: string): void
}

// Who looks at a page: the signed-in person, and the device their
// session signs with.
export interface Viewer {
  actor: string
  device: string
}

// A block: a component the detail view renders in its content, given the
// item's data, or a graft's data on it, the item's id, the embeds the
// page's slices draw, and who looks; and, on the page's tabs, each
// slice's own part of the record by its name (`parts`), which a block
// hands the plugs of a socket it draws.
export type Block<T = any> = Component<{ data: T; id: string; embeds?: Embeds; viewer?: Viewer | null; parts?: (slice: string) => unknown }>

// The comment box: a block that also reads whom a mention may name, by
// fetching it once it mounts; edit-time data, never awaited with the
// item at SSR.
export type Comment<T = any> = Component<{ data: T; id: string; embeds?: Embeds; viewer?: Viewer | null; readers?: () => Promise<unknown[]> }>

// The record's body: a block that also reads its own collection, since
// one `Body` in core body mounts every slice's, named by it alone.
export type BodyBlock<T = any> = Component<{ data: T; id: string; collection: string; viewer?: Viewer | null }>

// A block in a tab of the item's page: a bare block sits in the first,
// the overview, where it is a panel. A block in another tab names it by
// its handle, an extension's by one its owner's bindings export, never by
// a string.
export type Placed<T = any> = Block<T> | { tab: Tab; block: Block<T> }

// A tab of an item's page, a further view of the item: a collection
// scoped to it, or what is too big to summarise on its overview. Only the
// page's owner declares tabs, at most four, by `tabs` in its bindings,
// each a handle by its id: its page lists them, and a block or a scoped
// collection, its own or an extension's, names one by importing it. Only
// `tabs` makes one (`./handle.ts`).
class Tab extends Handle {
  static override readonly kind = 'tab'
  readonly id: string
  readonly label: string

  constructor(key: typeof mint, id: string, label: string) {
    super(key)
    this.id = id
    this.label = label
    Object.freeze(this)
  }
}

export type { Tab }

// A page's tabs by their ids, each its label: `tabs({ overview: 'Overview',
// tasks: 'Tasks' })` hands `.overview` and `.tasks`, the handles its page
// lists and its extenders import (_corpus/doc/architecture/axioms.md, "IV.
// Composition").
export const tabs = <K extends string>(labels: Record<K, string>): { [k in K]: Tab } =>
  Object.fromEntries(Object.entries<string>(labels).map(([id, label]) => [id, new Tab(mint, id, label)])) as { [k in K]: Tab }

// How a record's overview, its first tab, opens: on its body, the block
// editor, with the slice's panels inline in it after; or on its panels,
// with the body a Notes panel at their foot: the record page layout, a
// collection's layout being how its rows are laid out.
export type PageLayout = 'body' | 'panels'

// A collection a record's tab lists, scoped to the record: the rows of
// `collection` that name it, by a column `of` the record's collection, or
// a person's or a circle's, as its jump in Related counts them. It names
// the collection by its handle, imported from its owner's bindings, never
// by a string, and its tab by its handle.
export interface Scoped {
  tab: Tab
  collection: CollectionHandle
}

export interface Page<T = any> {
  // The kind of item, the tooltip on its name.
  eyebrow: string
  title: (data: T) => string
  // The record's reference, its id, the header's crumb.
  subtitle?: (data: T) => string
  // The record's own words where it holds them as text, a circle's
  // purpose or a report's caption, under its title.
  summary?: (data: T) => string | null | undefined
  // The drawer's label and value rows, and the records it links to.
  properties?: (data: T) => Prop[]
  related?: (data: T) => Link[]
  // Blocks in the drawer's Details, over its rows: a structured field set
  // where it is shown, as a task's assignee, since the content is the
  // record's free-form body.
  details?: Block<T>[]
  // False keeps the log's four, Created, Updated and by whom, out of the
  // Details' properties and in their own History at the drawer's foot,
  // for a page too crowded to carry them among its own fields.
  history?: boolean
  // What happened to the item, newest first; the page merges every
  // slice's and shows them oldest first, under its content.
  activity?: (data: T) => Event[]
  // The box that adds a comment, under the Activity, where the kind
  // takes comments.
  comment?: Comment<T>
  // The page's tabs, the first its default, as pills in the header: at
  // most four, in order, chosen by the slice that owns the collection,
  // its extensions placing their blocks in them. A tab past the first
  // that holds no block, as one whose extension is pruned, is not shown;
  // an extension the owner gives no tab is a jump in Related.
  tabs?: Tab[]
  // The page's record page layout: `body` for a record of words, which
  // opens on them; `panels`, unset, as most records are, for one of
  // structured data, which opens on its panels.
  layout?: PageLayout
  // The record's body, its own words: the block editor over its body, or
  // a text it is written in, as a motion's proposal. It opens the
  // overview in the `body` layout, and is the Notes panel at its foot in
  // the `panels` layout.
  body?: BodyBlock<T>
  // Its computed figures, sums and counts, each a `Stat` in the overview's
  // Figures panel with every slice's, never a property of the drawer.
  figures?: (data: T) => Prop[]
  // Its blocks, each in a tab; on the overview each is a panel (`Panel`),
  // after the body or before its Notes, which the layout check holds.
  blocks?: Placed<T>[]
  // The collections its tabs list, each scoped to the record: a tab the
  // owner names showing another collection's rows that name the record,
  // as the collection's page shows them, declared by the slice that joins
  // the two, as a project's Tasks.
  scoped?: Scoped[]
  // What this slice draws inside the item's blocks, by kind, as a
  // motion's discussion draws the documents its messages link.
  embeds?: Record<string, Embed<T>>
  // Its records' plug into core's embed socket, the owner's alone.
  embed?: EmbedPlug<T>
  // Writes on the item, in the header.
  actions?: Block<T>
  // The record as its write `action` would leave it, shown at once while
  // the write is under way (immediate intent): the slice's own evolve
  // applied to the event the write's command would log, made by
  // `by.actor` on `by.day` from the form's fields, `by.fields`, by the
  // names its command reads them by; null where the page predicts no such
  // write, whose result shows once it settles. It never judges the
  // write's guard.
  intends?: (action: string, data: T, by: { actor: string; day: string; fields: Record<string, string | string[]> }) => T | null
}

// A panel of the drawer, behind its tab: an icon, the label it is named
// by, and what it holds.
export interface DrawerPanel {
  id: string
  label: string
  icon: Component<any>
  body: Snippet
  // Something the panel wants seen while it is shut, as the View panel's
  // unsaved changes: a small dot on its tab, and said in its label.
  note?: string
}

// A badge beside the header's count, over the collection's `about`: the
// rows are paged on the server, so a figure over all of them is read there.
export type Status = (about: any) => { label: string; tone: Tone } | undefined

export interface View<R = any> {
  group?: Group
  // A heading a Settings collection sits under, Personal or
  // Organization.
  subgroup?: string
  title: string
  // A line under the title saying what the collection is, in its trade's
  // words.
  caption?: string
  icon: Component<any>
  columns: Column<R>[]
  // A form for a new item, behind the collection's New button.
  create?: Component<{ rows: R[]; about: any }>
  // A badge beside the header's count saying whether the whole collection
  // holds, as the log's verifying; the collection's `about`, from its
  // server side, is handed to it and to `create`.
  status?: Status
  // The views offered as tabs before the viewer's own, All after them.
  views?: Preset[]
  // How it looks before a view changes it, and the board's moves that are
  // writes.
  look?: Look
  shifts?: Shift[]
  empty?: string
  // Rows link to their detail; a collection without pages lists only.
  linked?: boolean
  // False keeps the collection out of the sidebar, as files are, which
  // belong to the records they are attached to; the command menu still
  // reaches it.
  listed?: boolean
  // Where a row links when it is not an item of the collection's own, as
  // what waits in the inbox links to where it is done.
  href?: (row: R) => string | undefined
  // The sidebar counts its rows for the acting member.
  counted?: boolean
}

// The theme a person wears: light, dark or the system's.
export type Theme = 'light' | 'dark' | 'system'

// A settings page a slice serves at `/settings/<name>`, in Settings'
// sidebar under its group, first in it: its title and icon, and the block
// that draws it, given what its server side read for the acting person,
// who looks, and the theme they wear. A page of one thing, served at
// `/settings/<name>/<id>` as a circle's features are, is `listed: false`:
// the sidebar names no thing, and the thing's own page links to it.
export interface SettingsPage<T = any> {
  subgroup: 'Personal' | 'Organization'
  title: string
  caption?: string
  listed?: boolean
  icon: Component<any>
  block: Component<{ data: T; viewer: Viewer | null; theme: Theme }>
  // What the page holds that cannot be changed there, read-only in the
  // drawer's Details as a record's properties are, as the scope's address;
  // a page holding none has no Details.
  properties?: (data: T) => Prop[]
}

// A collection a feat owns: its view, and its items' page if it has one.
export interface Owned<R = any, T = any> {
  view: View<R>
  page?: Page<T>
}

// What a graft, or the root, adds to a feat's collection: columns over the
// fields its server side adds to each row, and cards and blocks over its
// data on one item.
export interface Added<E = any> {
  columns?: Column[]
  // A badge over the collection's `about`, with what this adds to it.
  status?: Status
  // Preset views over the fields this adds, after the owner's.
  views?: Preset[]
  // A look over the fields this adds, each part of which overrides the
  // owner's, and the board moves it makes writes.
  look?: Look
  shifts?: Shift[]
  // A New form for a write of the extension's: one that replaces the
  // owner's, or, where the owner has none, one of several, as people take
  // an invitation (membership's) and a hire (employment's), each under its
  // `title`.
  create?: Component<{ rows: any[]; about: any }>
  title?: string
  // What it adds to the item's page, its blocks in the tabs the owner's
  // page declares; its subtitle stands where the owner's page gives none,
  // as a mandate reads as its policy's sentence.
  page?: Omit<Partial<Page<E>>, 'eyebrow' | 'title' | 'summary' | 'tabs' | 'layout' | 'body' | 'embed'>
}

// The sidebar's navigation, by group, `home`, `feature` and `platform`: a
// feature's collection names its `feature`, the feat that owns it; a
// collection's `count` is its rows for the acting member in the lensed
// circle, its pill; `waiting`, all of them whatever the lens, which a
// shut accordion's dot sums.
export type Nav = {
  group: string
  items: { href: string; title: string; icon: Component<any>; count?: number; waiting?: number; subgroup?: string; listed?: boolean; feature?: string }[]
}[]

// The menu items the navigation knows, as `feature.collection`: each
// collection a feat owns among the features', not the Inbox's or
// Settings', in the navigation's order.
export const items = (nav: Nav): string[] =>
  nav.filter((g) => g.group === 'feature').flatMap((g) => g.items.flatMap((i) => (i.feature ? [`${i.feature}.${i.href.slice(1)}`] : [])))

// A listing spelt as menu items alone: a menu item as it stands, a
// feature listed whole, as one waiting in the default group is, as the
// menu items of its feat, in their order, in its place under its group,
// of the menu items `known` (`items`); a feature that owns none is left
// out, as no menu lists it.
export function itemised(listing: string, known: string[]): string {
  return spell(
    listed(listing).flatMap((p) => {
      return p.value.includes('.') ? [p] : known.filter((k) => k.startsWith(`${p.value}.`)).map((value) => ({ value, group: p.group }))
    }),
  )
}

// A member the dev server may act as.
export interface Person {
  address: string
  name: string
}

// Somewhere the command menu jumps to.
export interface Jump {
  title: string
  sub?: string
  href: string
  kind: string
}

// What the shell renders of a slice: the collections it owns, which only
// `mounted` builds, from the slice's views by core's specs, and no slice
// writes by hand (`cella check feats`); the collections of others it
// extends; and its settings pages.
export interface App {
  name: string
  collections?: Record<string, Owned>
  extends?: Record<string, Added>
  settings?: Record<string, SettingsPage>
}

// A slice's views by core's four specs, each a typed handle the shell
// mounts the same way for every slice (_corpus/doc/architecture/code.md, "The
// client's api"): a collection, the rows a feat owns; a page, one of its
// items; a card, the fields a row shows as a board's or a gallery's card;
// and a dashboard, the views over its rows offered as tabs before the
// viewer's own. A page, a card and a dashboard name their collection by
// its handle, never by a string. Each is made only by its constructor,
// frozen, and refused where it was written by hand or copied
// (`./handle.ts`).
class CollectionHandle<R = any> extends Handle {
  static override readonly kind = 'collection handle'
  readonly spec = 'collection' as const
  readonly name: string
  readonly view: View<R>

  constructor(key: typeof mint, name: string, view: View<R>) {
    super(key)
    this.name = name
    this.view = view
    Object.freeze(this)
  }
}

class PageHandle<T = any> extends Handle {
  static override readonly kind = 'page handle'
  readonly spec = 'page' as const
  readonly collection: CollectionHandle
  readonly page: Page<T>

  constructor(key: typeof mint, of: CollectionHandle, page: Page<T>) {
    super(key)
    this.collection = minted(of, 'the collection a page is of', CollectionHandle)
    this.page = page
    Object.freeze(this)
  }
}

class CardHandle extends Handle {
  static override readonly kind = 'card handle'
  readonly spec = 'card' as const
  readonly collection: CollectionHandle
  readonly fields: string[]

  constructor(key: typeof mint, of: CollectionHandle, fields: string[]) {
    super(key)
    this.collection = minted(of, 'the collection a card is of', CollectionHandle)
    this.fields = fields
    Object.freeze(this)
  }
}

class DashboardHandle extends Handle {
  static override readonly kind = 'dashboard handle'
  readonly spec = 'dashboard' as const
  readonly collection: CollectionHandle
  readonly views: Preset[]

  constructor(key: typeof mint, of: CollectionHandle, views: Preset[]) {
    super(key)
    this.collection = minted(of, 'the collection a dashboard is of', CollectionHandle)
    this.views = views
    Object.freeze(this)
  }
}

export type { CardHandle, CollectionHandle, DashboardHandle, PageHandle }

export type ViewHandle = CollectionHandle | PageHandle | CardHandle | DashboardHandle

export const collection = <R>(name: string, view: View<R>): CollectionHandle<R> => new CollectionHandle(mint, name, view)

export const page = <T = any>(of: CollectionHandle, page: Page<T>): PageHandle<T> => new PageHandle(mint, of, page)

export const card = (of: CollectionHandle, fields: string[]): CardHandle => new CardHandle(mint, of, fields)

export const dashboard = (of: CollectionHandle, views: Preset[]): DashboardHandle => new DashboardHandle(mint, of, views)

// What a slice adds to another's collection, which it names by the
// collection's handle, imported from its owner's bindings, never by a
// string (_corpus/doc/architecture/axioms.md, "IV. Composition").
export interface Extension<E = any> {
  spec: 'extension'
  collection: CollectionHandle
  added: Added<E>
}

export const extend = (of: CollectionHandle, added: Added): Extension => ({ spec: 'extension', collection: minted(of, 'the collection an extension extends', CollectionHandle), added })

// The App the shell renders from a slice's handles, by spec: each
// collection its view, its page its items' page, its card the fields its
// look's cards show and its dashboard the views it offers; and the
// collections of others it extends, each by its handle, and its settings
// pages, which no spec holds, as it exports them beside its handles
// (`extensions`, `settings`). It refuses a
// collection declared twice, a handle whose collection the slice does not
// declare among them, a second page, card or dashboard of one
// collection, a second extension of one, and a handle core did not make,
// each naming what fixes it.
export function mounted(name: string, handles: readonly ViewHandle[], extensions?: readonly Extension[], settings?: Record<string, SettingsPage>): App {
  const collections: Record<string, Owned> = {}
  const owned = new Map<CollectionHandle, Owned>()
  for (const h of handles) {
    minted(h, `a view ${name} declares`, CollectionHandle, PageHandle, CardHandle, DashboardHandle)
    if (h.spec !== 'collection') {
      continue
    }
    if (collections[h.name]) {
      throw new Error(`${name} declares the collection ${h.name} twice: declare it once`)
    }
    const o: Owned = { view: h.view }
    collections[h.name] = o
    owned.set(h, o)
  }
  const seen = new Set<string>()
  for (const h of handles) {
    if (h.spec === 'collection') {
      continue
    }
    const o = owned.get(h.collection)
    if (!o) {
      throw new Error(`${name} declares a ${h.spec} of ${h.collection.name}, a collection it does not declare among its views: add the collection's handle beside it`)
    }
    if (seen.has(`${h.spec} ${h.collection.name}`)) {
      throw new Error(`${name} declares a second ${h.spec} of ${h.collection.name}: declare one`)
    }
    seen.add(`${h.spec} ${h.collection.name}`)
    if (h.spec === 'page') {
      o.page = h.page
    } else if (h.spec === 'card') {
      o.view = { ...o.view, look: { ...o.view.look, cards: h.fields } }
    } else {
      o.view = { ...o.view, views: h.views }
    }
  }
  const extended: Record<string, Added> = {}
  for (const e of extensions ?? []) {
    minted(e.collection, `the collection ${name} extends`, CollectionHandle)
    if (extended[e.collection.name]) {
      throw new Error(`${name} extends the collection ${e.collection.name} twice: extend it once`)
    }
    extended[e.collection.name] = e.added
  }
  return { name, collections, ...(extensions ? { extends: extended } : {}), ...(settings ? { settings } : {}) }
}

// An account a statement's line gathers, with its figure in each column,
// linking to its ledger.
export interface SheetAccount {
  code: string
  label: string
  href: string
  amounts: number[]
}

// A rubric of a financial statement, with its figure in each column: a
// heading names what follows and has none; a line gathers accounts, which
// it opens on; a total sums lines.
// A line of a table's totals, ruled off under its rows: a sum before
// VAT, the VAT, the total. A `total` is set heavier under its own rule;
// its figure lines up with the table's last column.
export interface Total {
  label: string
  value: unknown
  kind?: Kind
  // Its currency, where it is not the table's document's.
  currency?: string
  tone?: Tone
  total?: boolean
}

export interface SheetRow {
  id: string
  kind: 'heading' | 'line' | 'total'
  label: string
  amounts: (number | null)[]
  accounts?: SheetAccount[]
}
