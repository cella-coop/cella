import { carry, malformed, wire, type Command, type Collection, type Db, type Deps, type Done, type Extension, type Founds, type Joining, type Query, type Reaction, type SettingsPage, type Slice, type Source } from '@cella/org-db'
import type { Permission } from '@cella/org-commands'
import { slice as log } from '@cella/org-log/api'
import { slice as person } from '@cella/org-person/api'
import { slice as circle } from '@cella/org-circle/api'
import { slice as policy } from '@cella/org-policy/api'
import { slice as circlePolicy } from '@cella/org-graft-circle-policy/api'
import { slice as circlePerson } from '@cella/org-graft-circle-person/api'
import { slice as field } from '@cella/org-field/api'
import { along, feats, plugins, root } from './feats/index.ts'

// The server sides the shell mounts: core's, the people, the circles, the
// register, which keeps their policies, and the graft joining them, the
// log and the field store, whose
// analytical contract the shell serves, then every slice above core
// (`feats/`), each feat's collections, each graft's extensions of the
// feats it joins and the root's own.
export const slices: Slice[] = [person, circle, policy, circlePolicy, circlePerson, log, field, ...feats]

// The effects every plugin hooks, refused as the shell loads where one
// ties a feat no slice mounts or hooks an event its host does not declare
// public; `perform` runs them after the write they follow, and `react` in
// its transaction those of a plugin along a requirement edge.
export const registry = wire(slices, plugins, along)

export interface Mounted {
  owner: Slice
  collection: Collection
  extensions: { slice: Slice; extension: Extension }[]
}

const collections = new Map<string, Mounted>()
for (const s of slices) {
  for (const [name, collection] of Object.entries(s.collections ?? {})) {
    if (collections.has(name)) {
      throw new Error(`${s.name} and ${collections.get(name)?.owner.name} both own the collection ${name}`)
    }
    collections.set(name, { owner: s, collection, extensions: [] })
  }
}

// A graft extends only the collections of the feats it joins and of the
// feats they nest in, and a nested feat those of the feats it nests in;
// any slice those of core, which every feat builds on, but a core feat
// those of another core feat, which only a core graft joining both
// extends; the root may join any. A slice in parts names each `<slice>/<part>`, and each part
// reaches what its slice does.
const within = new Map(slices.flatMap((s) => (s.within ? [[s.name, s.within] as const] : [])))
const outer = (feat: string): string[] => {
  const up = within.get(feat)
  return up ? [up, ...outer(up)] : []
}
for (const s of slices) {
  for (const [name, extension] of Object.entries(s.extends ?? {})) {
    const mounted = collections.get(name)
    if (!mounted) {
      throw new Error(`${s.name} extends ${name}, which no slice owns`)
    }
    const reach = s.name.split('/')[0].split('-').flatMap((f) => [f, ...outer(f)])
    if (s.core && mounted.owner.core && mounted.owner !== s) {
      throw new Error(`${s.name} extends ${name}, ${mounted.owner.name}'s: no core feat extends another's collections, a core graft joining both does`)
    }
    if (s !== root && !mounted.owner.core && !reach.includes(mounted.owner.name)) {
      throw new Error(`${s.name} extends ${name}, ${mounted.owner.name}'s, which it does not join`)
    }
    for (const write of Object.keys(extension.actions ?? {})) {
      const other = mounted.extensions.find((e) => e.extension.actions?.[write])
      if (other) {
        throw new Error(`${s.name} and ${other.slice.name} both replace ${name}'s write ${write}`)
      }
    }
    mounted.extensions.push({ slice: s, extension })
  }
}

export const mounted = (name: string) => collections.get(name)

// Each kind of record a slice keeps that no collection lists, by the Ref
// kind it is named by, with its read of one as the viewer.
const records = new Map(slices.flatMap((s) => Object.entries(s.records ?? {})))

// A record by its Ref, `<kind>/<id>`, read as the viewer, through its
// collection's own read of one item, or the read its slice gives a kind
// no collection lists; null for one they cannot read, or of no kind
// mounted. What is held behind a record's read, its attachments and their
// bytes, is served only once this passes.
export async function readable(db: Db, ref: string): Promise<unknown | null> {
  const at = ref.indexOf('/')
  if (at < 1) {
    return null
  }
  const [kind, id] = [ref.slice(0, at), ref.slice(at + 1)]
  const item = mounted(kind)?.collection.item
  const read = records.get(kind)
  return item ? await item(db, id, new URLSearchParams()) : read ? await read(db, id) : null
}

// A write the collection's pages offer: an extension's, which replaces
// the owner's of the same name, as a graft that posts an invoice's issue
// replaces the invoice feat's issue; else the owner's.
export function action(name: string, write: string): Command | undefined {
  const m = collections.get(name)
  if (!m) {
    return undefined
  }
  return m.extensions.map((e) => e.extension.actions?.[write]).find((a) => a) ?? m.collection.actions?.[write]
}

// Who judges a write before it is made: the one slice that serves it, the
// membership feat; where none does, every write is judged as it is made.
const judging = slices.filter((s) => s.judges)
if (judging.length > 1) {
  throw new Error(`${judging.map((s) => s.name).join(' and ')} both judge a write before it is made`)
}
const judge = judging[0]?.judges

// Why the reader may not make each write a collection's pages offer on a
// record of each of `circles`, by the circle, `''` for none, then by the
// write's name, for those refused alone: every write of the collection,
// its owner's and its extensions', over every circle, judged in one read
// by the slice that judges them, which asks the guard's own SQL. A
// record's page asks of its own circle; a collection's page of the
// circles of the rows it draws, which their menus read.
export async function refusals(db: Db, name: string, circles: (string | null)[]): Promise<Record<string, Record<string, string>>> {
  const m = collections.get(name)
  if (!m || !judge || !circles.length) {
    return {}
  }
  const names = [...new Set([...Object.keys(m.collection.actions ?? {}), ...m.extensions.flatMap((e) => Object.keys(e.extension.actions ?? {}))])]
  const ops = new Map(names.flatMap((n) => {
    const a = action(name, n)
    return a ? [[n, a.op] as const] : []
  }))
  const judged = await judge(db, [...new Set(ops.values())], [...new Set(circles)])
  const refused: Record<string, Record<string, string>> = {}
  for (const j of judged) {
    const of = (refused[j.circle ?? ''] ??= {})
    for (const [n, op] of ops) {
      if (op === j.op) {
        of[n] = j.reason
      }
    }
  }
  return refused
}

// Every slice's verdicts, the ops its labels mark `verdict`, which a
// record's page judges by their own guards before it draws them
// (architecture/code.md, "Immediate intent").
const verdictOps = new Set(slices.flatMap((s) => s.verdicts ?? []))

// The writes a collection's pages offer that are verdicts, each by its
// name with the action that makes it, an extension's or the owner's.
export function verdicts(name: string): { write: string; action: Command }[] {
  const m = collections.get(name)
  if (!m) {
    return []
  }
  const names = new Set([...Object.keys(m.collection.actions ?? {}), ...m.extensions.flatMap((e) => Object.keys(e.extension.actions ?? {}))])
  return [...names].flatMap((write) => {
    const a = action(name, write)
    return a && verdictOps.has(a.op) ? [{ write, action: a }] : []
  })
}

// Every action name, for the routes' action tables.
export const writes = [
  ...new Set(
    [...collections.values()].flatMap((m) => [
      ...Object.keys(m.collection.actions ?? {}),
      ...m.extensions.flatMap((e) => Object.keys(e.extension.actions ?? {})),
    ]),
  ),
]

// Each collection's form serving a command, by the address the command
// is served at over HTTP, `<feat>/<verb>` of its permission: the
// collection, the write's name and the write its pages run. One address
// names one permission, though several forms may serve it, as a motion's
// proposal is served by each page that offers one.
export interface Served {
  collection: string
  write: string
  action: Command
}

const commanded = new Map<string, Served[]>()
for (const name of collections.keys()) {
  for (const write of writes) {
    const a = action(name, write)
    if (!a) {
      continue
    }
    const [feat, , verb] = a.op.split(':')
    const at = `${feat}/${verb}`
    const other = commanded.get(at)?.find((c) => c.action.op !== a.op)
    if (other) {
      throw new Error(`${a.op} and ${other.action.op} would both be served at POST /api/${at}`)
    }
    commanded.set(at, [...(commanded.get(at) ?? []), { collection: name, write, action: a }])
  }
}

export const commands = (feat: string, verb: string): Served[] => commanded.get(`${feat}/${verb}`) ?? []

// The reactions to a settled op, from every slice.
export const reactions = (op: Permission): Reaction[] => slices.flatMap((s) => s.on?.[op] ?? [])

// Runs the reactions to a settled op, in the transaction of the write
// that settled it, as `write` in `@cella/org-db` asks: a close carries an
// exit and the exit its freeze, each write a reaction makes an effect
// whose own reactions `write` runs in turn, five deep at most.
// Then the effects of each plugin along a requirement edge hooking it,
// each call an effect of it, which it stands only with (`carry`).
export async function react(op: Permission, request: unknown, deps: Deps): Promise<Done[]> {
  const out: Done[] = []
  for (const reaction of reactions(op)) {
    out.push(...(await reaction(request, deps)))
  }
  out.push(...(await carry(registry, op, request, deps)))
  return out
}

// A write's deps with the reactions every slice makes to it.
export const reacting = (deps: Deps): Deps => ({ ...deps, react })

// What a collection's rows are read from: its owner's select, then those
// of the extensions that add rows of their own, and each extension's
// select of the fields it adds to them. `@cella/org-db` composes them
// into one statement, as the acting member reads, and filters, orders and
// pages it there; under the member's lens, `lens`, it keeps only the lensed
// circle's rows, but in the Inbox, which is what waits on the member and
// reads whatever the lens. `need`, by the slice adding it, is which
// extensions' fields a read keeps, orders or counts by: those are joined
// to every row, and every other extension's is `shown`, joined only to
// the rows a page draws, once they are kept, ordered and cut, so a count,
// a tally or a filter's offers, which draw none, never join it, and a
// page merges it a page of times, never once a row; with none given,
// every extension's is joined to every row, as a record's own read does.
export function source(name: string, lens: string | null = null, need?: Set<string>): Source | undefined {
  const m = collections.get(name)
  if (!m) {
    return undefined
  }
  const listed = m.extensions.filter((e) => e.extension.list)
  const shown = need ? listed.filter((e) => !need.has(e.slice.name)) : []
  return {
    rows: [m.collection.list, ...m.extensions.map((e) => e.extension.rows)].filter((r) => r !== undefined),
    fields: listed.filter((e) => !need || need.has(e.slice.name)).map((e) => e.extension.list as string),
    ...(shown.length ? { shown: shown.map((e) => e.extension.list as string) } : {}),
    lens: name === 'inbox' ? null : lens,
  }
}

// The settings pages the slices serve, by the name in their address, and
// the writes each saves by.
const pages = new Map<string, SettingsPage>()
for (const s of slices) {
  for (const [name, page] of Object.entries(s.settings ?? {})) {
    if (pages.has(name)) {
      throw new Error(`two slices serve the settings page ${name}`)
    }
    pages.set(name, page)
  }
}

export const setting = (name: string) => pages.get(name)

// Every settings page's write name, for the settings route's action table.
export const saves = [...new Set([...pages.values()].flatMap((p) => Object.keys(p.actions ?? {})))]

// How an invitation's link is taken up, from the one slice that serves
// it, the membership feat; none where no slice does, as in a scope of
// core alone, whose every link is no one's.
const joins = slices.filter((s) => s.joins)
if (joins.length > 1) {
  throw new Error(`${joins.map((s) => s.name).join(' and ')} both serve invitations`)
}
export const joining: Joining | undefined = joins[0]?.joins

// How a scope whose log is empty is founded from its founding page, from
// the one slice that serves it, membership-motion; none where no slice
// does, as in a scope of core alone, whose founding page founds nothing.
const founders = slices.filter((s) => s.founds)
if (founders.length > 1) {
  throw new Error(`${founders.map((s) => s.name).join(' and ')} both serve the founding page`)
}
export const founding: Founds | undefined = founders[0]?.founds

// The queries the slices write in SQL, by slice and name, each a view of
// its slice's own schema, its names plain (`malformed`), refused as the
// shell starts otherwise; and refused where `GET /api/<slice>/<query>`
// could not reach it: a query of a slice named as a collection, whose
// path names an item, or of a slice's part, which no path of two names
// names.
const queries = new Map<string, Query>()
for (const s of slices) {
  for (const [name, q] of Object.entries(s.queries ?? {})) {
    const wrong = s.name.includes('/')
      ? `a part of a slice serves no query, since no path /api/<slice>/<query> names it: declare it on ${s.name.split('/')[0]}`
      : collections.has(s.name)
        ? `${s.name} is a collection's name too, so /api/${s.name}/${name} names one of its items: name the slice or the collection apart`
        : malformed(q, s.name.replaceAll('-', '_'))
    if (wrong) {
      throw new Error(`${s.name}'s query ${name}: ${wrong}`)
    }
    queries.set(`${s.name}/${name}`, q)
  }
}

export const queried = (slice: string, name: string) => queries.get(`${slice}/${name}`)

// Every call the shell serves over HTTP, which its description lists
// (`openapi.ts`): each collection by its name, each query by
// `<slice>/<query>` and each command's forms by `<feat>/<verb>`.
export const served = () => ({ collections: [...collections.keys()], queries: new Map(queries), commands: new Map(commanded) })
