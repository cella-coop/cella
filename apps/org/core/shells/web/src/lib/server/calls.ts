import { ask as asking, counts, lent, made, named as fielded, ordered, read, tallied, texts, today, type Borrow, type Condition, type Db, type Form, type Source } from '@cella/org-db'
import { defined, valued, valuing } from '@cella/org-field/api'
import { columns as customs, type Listed } from '@cella/org-field/models'
import { scoped } from '@cella/org-analytics/api'
import { anchor, declared, fields, grouping, itemised, items as known, LANE, limits, logged, offer, period, resolve, swimlane, wheres, type Field, type Sort, type Spec } from '@cella/org-ui/models'
import { named } from '@cella/org-log/api'
import type { Named } from '@cella/org-body/models'
import { people, person } from '@cella/org-person/api'
import { assembly, retired } from '@cella/org-circle/api'
import { circled, lensed, lensing } from '#lib/server/lens.ts'
import { drawn, keeping, widening } from '#lib/server/reads.ts'
import { port } from '#lib/server/analytics.ts'
import { published } from '#lib/server/published.ts'
import { mounted, queried, refusals, slices, source, verdicts } from '#lib/server/slices.ts'
import { collection as owned, columns, counted, extending, look, nav, providing, views } from '#lib/slices.ts'

// Which extensions a collection's read needs over every row, for the
// fields it keeps, orders or counts by: a count's, a tally's or a
// filter's offers' where, scope and keys, or a page's conditions, text
// filter, sort, group, lanes, counts and values; the rest a page joins to
// the rows it draws alone, and a read that draws none never joins. A key
// the owner's own names needs none, nor a logged field the owner does not
// select, which the log gives; a key `providing` cannot place, naming none of them it knows,
// fails closed to every extension, never none, so a field an extension's
// list reads without a declared column is never read as the owner's.
export const needing = (name: string, keys: string[]): Set<string> => {
  const by = providing(name)
  const all = extending(name)
  const need = new Set<string>()
  for (const k of keys) {
    const at = by[k]
    if (at === undefined && !logged.some((c) => c.key === k)) {
      all.forEach((s) => need.add(s))
    } else if (at) {
      need.add(at)
    }
  }
  return need
}

// The shell's queries over the slices' reads, as the slice registry
// mounts them: framework-free, each with the schema its argument is
// validated by, which the web shell serves as remote functions
// (`#lib/remote/`). Each runs on a connection the caller lends, reading as
// the session's person, so the row-level policies decide what it reads.

// What a call reads for: who, their cookies, which hold their lens, and
// the device they signed in on.
export interface Reader {
  actor: string | null
  session: { actor: string; device: string } | null
  cookies: { get(name: string): string | undefined }
}

// What is not there to read, or not the reader's: a transport answers it
// as a 404.
export class Missing extends Error {}
// A collection's custom fields, core field's engine's, where a field
// socket plugs its kind: those defined on the kind in the circles the
// reader reads its records in, across every circle, as field judges it.
async function custom(db: Db, kind: string | undefined): Promise<Listed[]> {
  return kind ? defined(db, kind) : []
}

// A source given its rows' custom values where a read keeps, orders,
// groups or counts by one of `keys`, each merged over a row its owner's
// select returned as the reader, so the read keeps, orders and pages its
// rows by them in SQL; else the source as it is, whose page reads the
// values of the rows it draws alone (`valued`).
function customised(s: Source, kind: string | undefined, listed: Listed[], keys: string[]): Source {
  return kind && listed.some((f) => keys.includes(f.id)) ? { ...s, valued: valuing(kind) } : s
}

// The keys a read names but its custom fields', which no extension
// provides: what `needing` places.
const placed = (keys: string[], listed: Listed[]) => keys.filter((k) => !listed.some((f) => f.id === k))

// A collection as the address asks for it: its view, its fields, the
// rows a read of it keeps, and what it reads them from, through the
// circle the member is in, but in a view that reads across
// circles, which reads every circle's rows the member reads; and which of
// its fields are answered with all their values (`full`): each
// enumeration, and the field a list, a table or a gallery groups its rows
// by, a board's columns are or a calendar's cards are coloured by (`by`),
// and the one a board's swimlanes group by (`lane`), as a board's columns
// and lanes are drawn from them and a calendar's inks handed out by them.
// The list and its Filter's offers open it alike.
async function opening(db: Db, name: string, search: string, who: Reader, scope: Condition[]) {
  const m = mounted(name)
  const named = source(name)
  if (!m || !named) {
    throw new Missing(`There is no collection ${name}`)
  }
  const url = new URLSearchParams(search)
  // Its custom fields are fields of its own, its table hiding each until
  // a view shows it.
  const listed = await custom(db, m.collection.fields)
  const fs = fields([...columns(name), ...customs(listed)])
  const inside = await lensed(db, who.cookies, who.actor)
  const tabs = [...views(name), ...(await circled(db, name, inside, url.get('v'), fs))]
  const own = look(name)
  const looks = listed.length ? { ...own, hide: [...(own.hide ?? []), ...listed.map((f) => f.id)] } : own
  const { id, spec, errors } = resolve(url, tabs, fs, looks)
  const keeps = keeping(spec, fs, looks.then)
  const seen = source(name, spec.across ? null : inside) ?? named
  const from = scope.length ? { ...seen, scope } : seen
  const by = grouping(spec, fs, looks)
  const lane = swimlane(spec, fs)
  const full = (f: Field) => f.type === 'enum' || ((f === by || f === lane) && f.type !== 'date')
  return { m, url, fs, tabs, looks, id, spec, errors, keeps, from, whole: scope.length ? { ...named, scope } : named, by, full, listed }
}

// A collection: the rows the view in the address keeps, its owner's and
// those its extensions add, as the acting member sees them, with the
// fields its extensions add to each, read in SQL a page at a time (`n`
// rows, group by group where the view groups them, in its sort, else the
// collection's order), in one statement with how many it
// keeps, how many of those hold the text filter, its tabs' counts and
// the values of the fields `opening` answers in full; the field
// its rows are ordered by first;
// and what its header says about it. What Filter offers of its other
// fields is `offers`', read once the Filter or the View panel opens, so
// a page reads no field's values over every row it does not draw by. A
// board reads its rows lane by lane, the first of each and how many each
// holds, and a calendar those on the days it shows. It reads only the rows of the circle the member is in,
// but in a view that reads across circles, and says where the lens
// leaves it whole. `search` is the page's address's query; `scope`, where
// a record's tab lists it, the conditions keeping its rows to those
// naming the record, which every part of the read keeps to.
export const collection = {
  schema: texts(['name', 'search']),
  async run(db: Db, { name, search }: { name: string; search: string }, who: Reader, scope: Condition[] = []) {
    const { m, url, fs, tabs, looks, id, spec, errors, keeps, from, whole: every, by, full, listed } = await opening(db, name, search, who, scope)
    const limit = drawn(url)
    const day = await today(db)
    const paged = spec.layout === 'list' || spec.layout === 'table' || spec.layout === 'gallery'
    // A list, a table or a gallery reads its rows group by group in its
    // board's order; a date groups by its month; groups not declared in
    // the look's lanes or a status's lifecycle, months among them, follow
    // the direction of the view's sort.
    const group =
      paged && by
        ? { field: by.key, values: declared(looks, by.key, by.states), ...(by.type === 'date' ? { month: true } : {}), ...(spec.sort ? { dir: spec.sort.dir } : {}) }
        : undefined
    // The field a board's swimlanes group by, none for a single lane.
    const lane = swimlane(spec, fs)
    // A board reads its cards lane by lane, a lane a swimlane's and a
    // column's value, the first `LANE` of each in the view's order, or as
    // many as the address asks of it, with how many each lane holds.
    const lanes = spec.layout === 'board' && by ? { by: [...(lane ? [lane.key] : []), by.key], limit: LANE, more: widening(url, lane ? 2 : 1) } : undefined
    const keep = placing(spec, fs, url, day, looks.then) ?? { ...keeps, ...(group ? { group } : {}) }
    const tallying = [{ where: spec.where }, keeps, ...tabs.filter((p) => !p.across).map((p) => ({ where: wheres(p.where, fs) }))]
    const vs = fs.filter(full).map((f) => f.key)
    // Only the extensions a field the page keeps, orders or counts by
    // comes from join every row; the rest join the rows it draws.
    const asks = [...fielded(keep), ...tallying.flatMap(fielded), ...vs, ...(lanes?.by ?? []), ...scope.map((c) => c.field)]
    const need = needing(name, placed(asks, listed))
    const lean = customised(source(name, from.lens ?? null, need) ?? from, m.collection.fields, listed, asks)
    const { rows: found, counts: numbers, values, groups, cells, whole } = await read(db, scope.length ? { ...lean, scope } : lean, {
      keep,
      ...(paged ? { limit } : {}),
      ...(lanes ? { lanes } : {}),
      counts: tallying,
      values: vs,
    })
    // Each row drawn with its custom fields' values under their ids, asked
    // of the rows the read returned, each served only where field finds the
    // reader reads its record, where the read has not merged them over
    // every row.
    const vals = listed.length && !lean.valued ? await valued(db, m.collection.fields!, found.map((r) => r.id)) : {}
    const rows = Object.keys(vals).length ? found.map((r) => ({ ...r, ...vals[r.id] })) : found
    const [kept = 0, matched = 0, ...near] = numbers
    // A tab reading across circles, as a circle's own view does, counts
    // every circle's rows the reader may read, as it reads them.
    const wide = tabs.filter((p) => p.across)
    const conditions = wide.map((p) => ({ where: wheres(p.where, fs) }))
    const far = wide.length ? await counts(db, customised(every, m.collection.fields, listed, conditions.flatMap(fielded)), conditions) : []
    const tallies = tabs.map((p) => (p.across ? far[wide.indexOf(p)] : near[tabs.filter((q) => !q.across).indexOf(p)]))
    const abouts = (await Promise.all(m.extensions.map((e) => e.extension.about?.(db, who.actor)))).filter((a) => a !== undefined)
    const own = (await m.collection.about?.(db, who.actor)) ?? null
    return {
      name,
      rows,
      kept,
      matched,
      about: abouts.length ? Object.assign({}, own, ...abouts) : own,
      values,
      // How many rows each value of the field the rows are grouped by
      // holds, across every page, a group's header's count.
      groups,
      // How many cards each of a board's lanes holds across every page.
      cells,
      today: day,
      views: tabs.map((p, i) => ({ ...p, count: tallies[i] ?? 0 })),
      view: id,
      spec,
      look: looks,
      // Its custom fields, each a column the page draws by its type.
      custom: listed,
      errors,
      // The field the rows are sorted by first and which way: the view's,
      // else the one the collection's read orders by first, which is
      // `declared`, what Order by's default names.
      sorted: spec.sort ? { key: spec.sort.field, dir: spec.sort.dir === 'desc' ? ('descending' as const) : ('ascending' as const) } : ordered(from),
      declared: ordered(from),
      // Whether the lens leaves the collection whole, its rows naming no
      // circle that owns them.
      whole,
      // Why the reader may not make each write the collection offers on
      // its records, by the circle that owns them, `''` for none, then by
      // the write's name: every circle the rows drawn name, judged in one
      // read, which their menus read.
      refused: who.actor ? await refusals(db, name, [...new Set(rows.map(circleOf))]) : {},
      // The feats the coop retired: the page draws no form of a slice
      // joining one, which is built read-only.
      retired: await retired(db),
    }
  },
}

// A collection as a record's tab lists it: `name`'s rows that name the
// record `id` of the collection `of`, by the column that does, as its
// jump in Related counts them, read as any collection's page is, its view,
// filters and paging in `search`.
export const within = {
  schema: texts(['name', 'search', 'of', 'id']),
  async run(db: Db, { name, search, of, id }: { name: string; search: string; of: string; id: string }, who: Reader) {
    const key = naming(name, of)
    if (!key) {
      throw new Missing(`No row of ${name} names a record of ${of}`)
    }
    return collection.run(db, { name, search }, who, [{ field: key, is: [id] }])
  },
}

// What a collection's Filter offers, and its View panel groups by: the
// values of each field but a date that `opening` does not answer in full,
// over the rows the view's other conditions keep, where they number at
// most `limits.values`, else none; read apart from the collection's page,
// once the Filter or the View panel opens, as the rows of the view in
// the address. `scope` as `collection`'s.
export const offers = {
  schema: texts(['name', 'search']),
  async run(db: Db, { name, search }: { name: string; search: string }, who: Reader, scope: Condition[] = []) {
    const { m, fs, keeps, from, full, listed } = await opening(db, name, search, who, scope)
    // A sum's value is its amount and its currency together, which Filter
    // does not offer.
    const sum = new Set(listed.filter((f) => f.type === 'money').map((f) => f.id))
    const few = fs.filter((f) => !full(f) && f.type !== 'date' && !sum.has(f.key)).map((f) => f.key)
    // Offers reads no row of its own, only each key's values over the
    // rows `keeps` keeps: the extensions those keys, `keeps`'s own
    // fields and the scope name, never every extension a page's full row
    // would, and its rows' custom values only where it names one.
    const asks = [...few, ...fielded(keeps), ...scope.map((c) => c.field)]
    const need = needing(name, placed(asks, listed))
    const lean = customised(source(name, from.lens ?? null, need) ?? from, m.collection.fields, listed, asks)
    return (await read(db, scope.length ? { ...lean, scope } : lean, { few: { keys: few, most: limits.values, keep: keeps } })).values
  },
}

// A record's tab's offers, as `within` scopes its collection.
export const offersWithin = {
  schema: texts(['name', 'search', 'of', 'id']),
  async run(db: Db, { name, search, of, id }: { name: string; search: string; of: string; id: string }, who: Reader) {
    const key = naming(name, of)
    if (!key) {
      throw new Missing(`No row of ${name} names a record of ${of}`)
    }
    return offers.run(db, { name, search }, who, [{ field: key, is: [id] }])
  },
}

// In a calendar, the rows the view keeps on the days it shows: the month
// or week around the day the address is at, else today's, by the date it
// places them by, the first when the view names none.
function placing(spec: Spec, fs: Field[], url: URLSearchParams, today: string, then?: Sort) {
  const on = fs.find((f) => f.key === spec.on) ?? fs.find((f) => f.type === 'date')
  if (spec.layout !== 'calendar' || !on) {
    return undefined
  }
  const { days } = period(anchor(url.get('at'), today), spec.span, today)
  return { ...keeping(spec, fs, then), where: [...spec.where, { field: on.key, from: days[0]?.day ?? today, to: days.at(-1)?.day ?? today }] }
}

// An item: its owner's data, given the address, and each extension's data
// on it, by slice, with who looks, for a block that offers what only the
// viewer may do, and when and by whom it was created and last updated, as
// the log has it, once the reader has read it. Of another circle's, it is
// none to the reader.
export const item = {
  schema: texts(['name', 'id', 'search']),
  // Read on one connection, inside the one transaction its caller holds,
  // as REST's read of an item is: it judges no verdict, whose dry run
  // needs a transaction of its own to roll back.
  run: (db: Db, arg: { name: string; id: string; search: string }, who: Reader) => item.read((fn) => fn(db), arg, who, false),
  // Its reads, each on a connection `borrow` lends for it alone: a page's
  // server lends each its own, so Postgres runs them at once, the record
  // and its extensions', then, once the record is read and so the
  // reader's, its writes judged, its jumps, its links and its embeds;
  // one connection lent for all runs them one after another. Each read
  // holds its connection only while it runs, never while it waits on
  // another: pages share the pool's six and wait their turn for one, but
  // no read holds one while it waits for the next, so none waits on
  // itself. `foresee`, its verdicts are judged last, each in a transaction
  // its borrow lends and rolls back.
  async read(borrow: Borrow, { name, id, search }: { name: string; id: string; search: string }, who: Reader, foresee = true) {
    const m = mounted(name)
    const one = m?.collection.item
    if (!m || !one) {
      throw new Missing(`There is no collection ${name} with pages`)
    }
    const [found, added, stamped, day, gone] = await Promise.all([
      borrow((db) => one(db, id, new URLSearchParams(search))),
      Promise.all(m.extensions.filter((e) => e.extension.item).map((e) => borrow(async (db) => [e.slice.name, await e.extension.item?.(db, id, who.actor)] as const))),
      borrow((db) => made(db, [id])),
      // The scope's day, which a write the page predicts is dated by.
      borrow((db) => today(db)),
      // The feats the coop retired, whose slices the page draws read-only.
      borrow((db) => retired(db)),
    ])
    if (!found) {
      throw new Missing(`${name} has no ${id}`)
    }
    const viewer = who.session && { actor: who.session.actor, device: who.session.device }
    const [refused, jumped, linked, embeds] = await Promise.all([
      // Why the reader may not make each write the page offers, by its
      // name, judged before they make it: a form that is its one button
      // draws itself unavailable, saying why.
      who.actor ? borrow(async (db) => judging(db, name, await owning(db, name, id, found))) : {},
      borrow((db) => jumps(db, name, id, who)),
      borrow((db) => linking(db, name, id)),
      borrow((db) => embedding(db, [found, ...added.map(([, a]) => a)])),
    ])
    // Then each verdict the reader holds the power for, judged by its own
    // guards for the record, as the notary would judge it now.
    const foreseen = foresee && who.actor && who.session ? await foreseeing(borrow, name, id, { actor: who.actor, device: who.session.device }, refused) : {}
    return {
      name,
      id,
      item: found,
      added: Object.fromEntries(added),
      viewer,
      refused,
      foreseen,
      made: stamped[id] ?? null,
      day,
      jumps: jumped,
      linking: linked,
      embedded: embeds,
      // The feats the coop retired: the page draws no form of a slice
      // joining one, which is built read-only.
      retired: gone,
    }
  },
}

// A form with nothing in it: a verdict's, which reads no field, its
// record its id.
const unfilled: Form = { get: () => '', all: () => [], file: () => null }

// Why the reader may not make each verdict a record's page offers, by its
// name, of those `refused` leaves, whose power they hold: each made as a
// dry run the notary judges (`dry` with `judged` in `@cella/org-db`'s
// `Deps`), its load as the reader, its state in a transaction begun as
// their device, every guard registered for its op run on what it would
// leave by `cella.judge`, then rolled back, nothing signed or appended
// (architecture/code.md, "Immediate intent"). Each is judged on the record as
// read, which the page draws its verdict by only while it draws that
// read; one that would apply says nothing, nor one whose form reads a
// field, which is judged as it is made, on what was given.
async function foreseeing(borrow: Borrow, name: string, id: string, who: { actor: string; device: string }, refused: Record<string, string>): Promise<Record<string, string>> {
  const deps = {
    ...lent(borrow),
    actor: who.actor,
    sign: () => Promise.reject(new Error('a dry run signs nothing')),
    dry: { device: who.device, judged: true },
  }
  const judged = await Promise.all(
    verdicts(name)
      .filter(({ write, action }) => !(write in refused) && !Object.keys(action.fields ?? {}).length)
      .map(async ({ write, action }) => {
        const { done } = await action.run(unfilled, deps, id)
        return done.state === 'refused' && done.reason ? [[write, done.reason] as const] : []
      }),
  )
  return Object.fromEntries(judged.flat())
}

// Every Ref the page's bodies embed, its item's own and its extensions'
// alike, a draft, a version or a meeting's minutes, each resolved as the
// reader by `<kind>/<id>`, so the page renders its embeds whole.
async function embedding(db: Db, data: unknown[]): Promise<Record<string, Awaited<ReturnType<typeof embedded.run>>>> {
  const refs = new Set<string>()
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) {
      x.forEach(walk)
    } else if (x && typeof x === 'object') {
      const b = x as Record<string, unknown>
      if (b.type === 'embed' && typeof b.embed === 'string' && typeof b.ref === 'string' && b.ref) {
        refs.add(`${b.embed}/${b.ref}`)
      }
      Object.values(b).forEach(walk)
    }
  }
  walk(data)
  const kinds = [...refs].map((r) => [r, r.slice(0, r.indexOf('/')), r.slice(r.indexOf('/') + 1)] as const).filter(([, kind]) => owned(kind)?.page?.embed)
  return Object.fromEntries(await Promise.all(kinds.map(async ([r, kind, id]) => [r, await embedded.run(db, { kind, id })] as const)))
}

// What links to a record, its Linked from: the Refs to it the reference
// index keeps, each resolved through its collection's own read of one
// item as the reader, so a record they read shows by its title and links
// to its page, and one they do not, or of a collection pruned away, shows
// as Restricted by its role's words alone, never its id, kind or title.
// Asked only of a record the reader has read.
export async function linking(db: Db, name: string, id: string): Promise<{ label: string; sub: string; href?: string; collection?: string }[]> {
  const { rows } = await db.query<{ from_kind: string; from_id: string; label: string }>('SELECT from_kind, from_id, label FROM cella.linking($1, $2)', [name, id])
  return Promise.all(
    rows.map(async (r) => {
      const one = mounted(r.from_kind)?.collection.item
      const found = one ? await one(db, r.from_id, new URLSearchParams()) : null
      const page = owned(r.from_kind)?.page
      return found
        ? { label: page?.title(found) || r.from_id, sub: r.label, href: `/${r.from_kind}/${encodeURIComponent(r.from_id)}`, collection: r.from_kind }
        : { label: 'Restricted', sub: r.label }
    }),
  )
}

// A Ref a body embeds, resolved as its reader, through its collection's
// own read of one item, as Linked from resolves one: a record they read
// by its title, its page and what that read gives, for its plug to draw;
// one they do not, of a collection pruned away or of one no plug offers
// to the socket, as Restricted, which says nothing more of it.
export const embedded = {
  schema: texts(['kind', 'id']),
  async run(db: Db, { kind, id }: { kind: string; id: string }): Promise<{ title: string; href: string; item: unknown } | { restricted: true }> {
    const one = owned(kind)?.page?.embed ? mounted(kind)?.collection.item : undefined
    const found = one ? await one(db, id, new URLSearchParams()) : null
    return found ? { title: owned(kind)?.page?.title(found) || id, href: `/${kind}/${encodeURIComponent(id)}`, item: found } : { restricted: true }
  },
}

// The records an embed of a kind may show, as its picker offers them:
// those its collection's index names to the reader, by id and title.
export const embeddable = {
  schema: texts(['kind']),
  async run(db: Db, { kind }: { kind: string }): Promise<{ ref: string; label: string }[]> {
    const index = owned(kind)?.page?.embed ? mounted(kind)?.collection.index : undefined
    return (index ? await index(db) : []).map((e) => ({ ref: e.id, label: e.title }))
  },
}

// Whether the reader reads a record, as its page's own read judges it:
// the owner's read of the item, as the reader, the row-level policies
// deciding; what presence on its page is shown to, and announced by.
export const reads = {
  schema: texts(['name', 'id']),
  async run(db: Db, { name, id }: { name: string; id: string }): Promise<boolean> {
    const one = mounted(name)?.collection.item
    return !!one && !!(await one(db, id, new URLSearchParams()))
  },
}

// Whom a mention of an item may name, by the collection and the record:
// edit-time data for the comment box's mention picker, read by the
// browser only once the box mounts, never with the item at SSR.
export const readers = {
  schema: texts(['name', 'id']),
  async run(db: Db, { name, id }: { name: string; id: string }, who: Reader): Promise<Named[]> {
    const m = mounted(name)
    const fn = m?.collection.readers
    if (!m || !fn) {
      throw new Missing(`There is no collection ${name} with readers`)
    }
    return (await fn(db, id, who.actor)) as Named[]
  },
}

// The column of collection `from` whose value names a record of
// `collection`: the first that says it is `of` it, else the first holding
// a person's address for `people` or a circle's id for `circles`; never
// one the log adds, who created or last updated the row.
const naming = (from: string, collection: string): string | undefined => {
  const own = columns(from).filter((c) => !logged.includes(c))
  const kind = collection === 'people' ? 'person' : collection === 'circles' ? 'circle' : undefined
  return (own.find((c) => c.of === collection) ?? own.find((c) => kind && c.kind === kind))?.key
}

// Where a record's page jumps to, the drawer's Related: every other
// collection whose rows name it, by the column that does, with how many
// of them the reader sees through their lens, as that collection's page
// filtered to the record shows them, every collection's counted together
// in the core read's one grouped statement, not one per collection; a
// collection holding none is no jump, nor one of home or Settings, what
// waits on the reader and their own.
async function jumps(db: Db, name: string, id: string, who: Reader) {
  const lens = await lensed(db, who.cookies, who.actor)
  // Every other collection that could hold a jump, each with the column
  // that would name this record and the rows the reader's lens leaves it,
  // where it has both.
  const asks = slices
    .flatMap((s) => Object.keys(s.collections ?? {}))
    .filter((c) => c !== name && !owned(c)?.view.group)
    .map((c) => {
      const key = naming(c, name)
      // A tally reads no row of its own, only the column naming this
      // record: the one extension it may be on, never the others.
      const from = key ? source(c, lens, needing(c, [key])) : undefined
      return key && from ? { collection: c, where: [{ field: key, is: [id] }], from } : undefined
    })
    .filter((a): a is { collection: string; where: { field: string; is: string[] }[]; from: Source } => a !== undefined)
  // Every one of their counts, together in one statement: through the
  // same reader-scoped rows a single count reads, never a raw query past
  // them, so a count here never counts a row the reader may not see.
  const tallies = await tallied(
    db,
    asks.map((a) => ({ key: a.collection, s: a.from, where: a.where })),
  )
  return asks
    .filter((a) => tallies[a.collection])
    .map((a) => ({ collection: a.collection, count: tallies[a.collection], href: `/${a.collection}?${new URLSearchParams({ where: JSON.stringify(a.where) })}` }))
}

// Every item the command menu can jump to, from each collection's index.
export const index = {
  async run(db: Db) {
    const names = slices.flatMap((s) => Object.keys(s.collections ?? {}))
    const items = await Promise.all(
      names.map(async (name) => {
        const index = mounted(name)?.collection.index
        const entries = index ? await index(db) : []
        return entries.map((e) => ({ title: e.title, sub: e.sub, href: `/${name}/${encodeURIComponent(e.id)}`, kind: name }))
      }),
    )
    return items.flat()
  },
}

// What the shell around every page reads: the scope, who is signed in,
// everyone the coop knows by address, so a person shows by name wherever
// a page names them, the circles the coop selector offers, each with the
// menu items it shows, which the sidebar draws for the circle the member is in, and
// the one the member lensed the coop on, and how many rows the counted collections
// hold for them, as what waits on them, the owner's and its extensions',
// counted in SQL. `waiting` is every one of them, whole whatever the lens,
// as a shut accordion's dot reads it; `counts` those in the lensed circle,
// the count the collection's page heads with, as its pill reads it. Signed
// out, it is the scope alone. The circle the member is in is resolved
// once (`chosen`, by `lensing`), never asked of `lensed` again past it,
// which would look it up a second time; and each counted collection's
// whole tally and its tally in that circle are read together, as the one
// statement `counts` takes more than one keep in, never a second
// round trip for rows `counts` above has already read once.
export const shell = {
  async run(db: Db, who: Reader) {
    const s = await named(db)
    const someone = who.actor ? await person(db, who.actor) : null
    const chosen = someone ? await lensing(db, who.cookies, someone.address) : { circles: [], lens: null }
    const inside = someone ? (chosen.lens?.id ?? (await assembly(db))) : null
    const waiting: Record<string, number> = {}
    const held: Record<string, number> = {}
    for (const name of someone ? counted() : []) {
      // A plain count over every row, no field asked after: no extension
      // is needed to read it. `through`'s lens is null for a collection
      // (the inbox) that keeps it whole whatever the lens, so the second
      // keep, the rows the circle the member is in owns or that name
      // none, is added only where it would narrow anything.
      const none = new Set<string>()
      const whole = source(name, null, none)
      const through = source(name, inside, none)
      const keeps = [{ where: [] }, ...(through?.lens ? [{ where: [{ field: 'circle', is: [through.lens, ''] }] }] : [])]
      const [total, scoped] = whole ? await counts(db, whole, keeps) : [0]
      waiting[`/${name}`] = total ?? 0
      held[`/${name}`] = through?.lens ? (scoped ?? 0) : waiting[`/${name}`]
    }
    // Each circle's features spelt as the menu items it shows, a feature
    // listed whole as its feat's, so the sidebar draws one entry an item.
    const menu = known(nav())
    const circles = chosen.circles.map((c) => ({ ...c, features: itemised(c.features ?? '', menu) }))
    return {
      scope: { address: s.address ?? 'no scope', name: s.name ?? s.address ?? 'No scope', legal: s.legal, logo: s.logo },
      actor: someone && { address: someone.address, name: someone.name },
      people: someone ? Object.fromEntries((await people(db)).map((p) => [p.address, p.name])) : ({} as Record<string, string>),
      counts: held,
      waiting,
      circles,
      lens: circles.find((c) => c.id === chosen.lens?.id) ?? null,
    }
  },
}

// A query a slice writes in SQL, by the slice and its name, its own
// argument given as an address's query string (`search`), which the
// query's schema validates: its rows as the reader reads them through its
// view. One no slice declares is none. One the slice publishes in its
// analytical contract reads as its owner, so it is read through the
// analytics port as a report of its one view for the
// reader of `db`: the rows of a scoped view whose circles they read it in
// and their own, the cells of a counted view open books shares with them.
// Its query string is held only past what a request's head carries, so
// what bounds an argument is the query's own schema, each value counted
// in characters as the description counts it, never its percent-encoded
// length.
export const ask = {
  schema: texts(['slice', 'name', 'search'], 1 << 16),
  async run(db: Db, { slice, name, search }: { slice: string; name: string; search: string }) {
    const q = queried(slice, name)
    if (!q) {
      throw new Missing(`${slice} has no query ${name}`)
    }
    const arg = Object.fromEntries(new URLSearchParams(search))
    return q.published ? published(scoped(port, db), q, arg) : asking(db, q, arg)
  },
}

// Why the reader may not make each write a record's page offers, by its
// name, judged over the circle that owns the record.
const judging = async (db: Db, name: string, circle: string | null) => (await refusals(db, name, [circle]))[circle ?? ''] ?? {}

// The circle a row or an item names as its owner, or none.
const circleOf = (row: unknown) => offer.owner(row) || null

// The circle that owns a record, which the writes on it name: the one its
// item names, else the one its row in the collection's list names, or
// none, where neither names one, which asks whether the reader holds a
// power at all.
async function owning(db: Db, name: string, id: string, item: unknown): Promise<string | null> {
  const own = circleOf(item)
  const from = source(name)
  if (own || !from) {
    return own
  }
  const [row] = (await read(db, from, { keep: { where: [{ field: 'id', is: [id] }] }, limit: 1 })).rows
  return circleOf(row)
}
