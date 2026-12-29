import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// A document's state evolved from its domain events (architecture/record-changes.md,
// "Domain events over time"): a document started under its id, with its
// title, in its circle, and its opening update; each update appended,
// version saved, comment made, adoption and generation under the numbers
// and with the bytes, snapshot, frontier and version vector its entry
// names; its draft's embeds as the last entry restating them left them;
// a comment's text as the commitment the log keeps. A version's canonical
// JSON, hash and plain text, which the database computes from its
// snapshot, evolve leaves out, holding the snapshot they are computed
// from, and so it leaves to the folds the refusals that read them: a
// snapshot hashing otherwise than its entry, an update digesting
// otherwise, a quote the version does not hold. The folds stay the
// authority: its test holds a log folded by them and replayed by this
// evolve equal, row for row, as every e2e scenario folded holds its log
// (`_e2e/fold.ts`).

import type { Page } from './document.ts'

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

// A personal value as the log keeps it: its commitment, in hex.
export interface Commitment {
  $commit: string
}

// A comment's text as the log committed to it, by the entry that did;
// its commitment null once an erasure of its author took it.
export interface Committed {
  commitment: string | null
  n: number
}

export interface DocRow {
  id: string
  title: string
  circle: string
  embeds: string[]
}

// An update, its bytes in hex.
export interface UpdateRow {
  n: number
  receipt: number
  document: string
  author: string | null
  at: string
  bytes: string
  circle: string
}

// A version, its snapshot in hex, its frontier and version vector as
// JSON; not its canonical form, hash or plain text.
export interface VersionRow {
  id: string
  document: string
  n: number
  saved: string
  snapshot: string
  frontier: unknown
  vv: unknown
  circle: string
}

export interface CommentRow {
  id: number
  version: string
  author: string
  at: string
  quote: string | null
  anchor: unknown
  text: Committed
  resolved: boolean
  circle: string
}

export interface AdoptionRow {
  n: number
  receipt: number
  document: string
  version: string
  base: string | null
  adopted: string
  circle: string
}

export interface GenerationRow {
  document: string
  version: string
  motion: string
  day: string
  circle: string
}

// A generated document, as only the founding carries one.
export interface GeneratedRow {
  document: string
  circle: string
  template: unknown
}

// The document feat's state as evolve makes it from the log, each table's
// rows by their key: a generation's its version and motion.
export interface Evolved {
  documents: Map<string, DocRow>
  updates: Map<number, UpdateRow>
  versions: Map<string, VersionRow>
  comments: Map<number, CommentRow>
  adoptions: Map<number, AdoptionRow>
  generations: Map<string, GenerationRow>
  generated: Map<string, GeneratedRow>
}

export const empty = (): Evolved => ({
  documents: new Map(),
  updates: new Map(),
  versions: new Map(),
  comments: new Map(),
  adoptions: new Map(),
  generations: new Map(),
  generated: new Map(),
})

export const cited = (g: { version: string; motion: string }) => `${g.version} ${g.motion}`

// Document's domain events, each an entry of one of its commands read as
// its folds read it: a document started, by its create or by a creation
// another slice's entry carries (`document.fold_creating`); an update
// appended; a version saved; a comment made; an adoption; a generation.
// An erasure of an author's `profile` data takes the commitments to
// their comments' text, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'started'; n: number; actor: string; date: string; p: Record<string, unknown> }
  | { type: 'edited'; n: number; actor: string; date: string; p: Record<string, unknown> }
  | { type: 'saved'; n: number; date: string; p: Record<string, unknown> }
  | { type: 'commented'; n: number; actor: string; date: string; p: Record<string, unknown> }
  | { type: 'adopted'; n: number; date: string; p: Record<string, unknown> }
  | { type: 'generated'; n: number; actor: string; date: string; p: Record<string, unknown> }
  | { type: 'erased'; n: number; author: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { started: 1, edited: 1, saved: 1, commented: 1, adopted: 1, generated: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`document: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

// A JSON value as its column holds it, parsed from the text a founding
// carries it as.
const json = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : (v ?? null))

// Bytes in hex as a column holds them: lower case, without the `\x` a
// founding carries them with.
const hex = (v: unknown) => String(v).replace(/^\\x/, '').toLowerCase()

const committed = (value: unknown, n: number, id: string): Committed => {
  const c = (value as Partial<Commitment> | null)?.$commit
  if (!value || typeof value !== 'object' || typeof c !== 'string') {
    throw new Error(`document: entry ${n} keeps the text of comment ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: c, n }
}

// The domain event an entry of the log is, or null for one that changes
// no document's row: another feat's, or one whose creation `started`
// names none.
export function event(entry: Entry, started: (entry: Entry) => Record<string, unknown> | null = () => null): Event | null {
  const { n, actor, date, payload: p } = entry
  switch (entry.op) {
    case 'document:document:create':
      return { type: 'started', n, actor, date, p }
    case 'document:document:edit':
      return { type: 'edited', n, actor, date, p }
    case 'document:document:version':
      return { type: 'saved', n, date, p }
    case 'document:document:comment':
      return { type: 'commented', n, actor, date, p }
    case 'document:document:adopt':
      return { type: 'adopted', n, date, p }
    case 'document:document:generate':
      return { type: 'generated', n, actor, date, p }
    default: {
      const created = started(entry)
      return created ? { type: 'started', n, actor, date, p: created } : null
    }
  }
}

const held = (s: Evolved, document: string, n: number, what: string): DocRow => {
  const d = s.documents.get(document)
  if (!d) {
    throw new Error(`document: entry ${n} ${what} ${document}, which the documents do not hold`)
  }
  return d
}

// The update an entry appends, as `document.fold_update` appends it:
// under the number and at the receipt it names, its bytes the entry's,
// its actor's on its day, in its document's circle.
function append(s: Evolved, n: number, actor: string, date: string, document: string, p: Record<string, unknown>) {
  const d = held(s, document, n, 'appends an update to')
  const at = Number(p.appended)
  if (s.updates.has(at)) {
    throw new Error(`document: entry ${n} appends update ${at}, which is already there`)
  }
  s.updates.set(at, { n: at, receipt: Number(p.receipt), document, author: actor, at: date, bytes: hex(p.update), circle: d.circle })
}

// The version an entry saves, as `document.fold_saved` saves it: under
// the number it names, on its day, its snapshot, frontier and version
// vector the entry's, in its document's circle.
function save(s: Evolved, n: number, date: string, document: string, p: Record<string, unknown>) {
  const d = held(s, document, n, 'saves a version of')
  const k = Number(p.n)
  const id = `${document}@${k}`
  if (!(k > 0)) {
    throw new Error(`document: entry ${n} saves ${document} under ${JSON.stringify(p.n)}, not a number above none`)
  }
  if (s.versions.has(id)) {
    throw new Error(`document: entry ${n} saves ${id}, which is already there`)
  }
  s.versions.set(id, { id, document, n: k, saved: date, snapshot: hex(p.snapshot), frontier: p.frontier ?? null, vv: p.vv ?? null, circle: d.circle })
}

// The draft's embeds as the entry restates them, as `document.fold_embeds`
// sets them: each document held that its `refs` name in the role `embeds`
// takes them, in their order; one it names none of keeps its own.
function embed(s: Evolved, p: Record<string, unknown>) {
  const refs = Array.isArray(p.refs) ? (p.refs as { from?: string; role?: string; to?: unknown }[]) : []
  for (const r of refs) {
    const id = r.role === 'embeds' && r.from?.startsWith('documents/') ? r.from.slice('documents/'.length) : null
    const d = id === null ? undefined : s.documents.get(id)
    if (d) {
      s.documents.set(d.id, { ...d, embeds: Array.isArray(r.to) ? r.to.map(String) : [] })
    }
  }
}

// The adoption an entry makes, as `document.fold_adoption` makes it: of a
// version its document holds, under the number and at the receipt it
// names, from the base it names, on its day.
function adopt(s: Evolved, n: number, date: string, p: Record<string, unknown>) {
  const document = String(p.document)
  const d = held(s, document, n, 'adopts a version of')
  const version = String(p.version)
  if (s.versions.get(version)?.document !== document) {
    throw new Error(`document: entry ${n} adopts ${version}, which ${document} does not hold`)
  }
  const k = Number(p.adoption)
  if (s.adoptions.has(k)) {
    throw new Error(`document: entry ${n} makes adoption ${k}, which is already there`)
  }
  s.adoptions.set(k, { n: k, receipt: Number(p.receipt), document, version, base: text(p.base), adopted: date, circle: d.circle })
}

// The state after an event, from the one before it, as the event's fold
// writes it; a fresh state, the one before it unchanged.
export function evolve(before: Evolved, e: Event): Evolved {
  const s: Evolved = {
    documents: new Map(before.documents),
    updates: new Map(before.updates),
    versions: new Map(before.versions),
    comments: new Map(before.comments),
    adoptions: new Map(before.adoptions),
    generations: new Map(before.generations),
    generated: before.generated,
  }
  switch (e.type) {
    case 'started': {
      const id = String(e.p.document)
      if (s.documents.has(id)) {
        throw new Error(`document: entry ${e.n} starts ${id}, which is already there`)
      }
      const circle = text(e.p.circle)
      if (circle === null) {
        throw new Error(`document: entry ${e.n} starts ${id} in no circle`)
      }
      s.documents.set(id, { id, title: String(e.p.title), circle, embeds: [] })
      if (e.p.update !== null && e.p.update !== undefined) {
        append(s, e.n, e.actor, e.date, id, e.p)
      }
      embed(s, e.p)
      return s
    }
    case 'edited':
      append(s, e.n, e.actor, e.date, String(e.p.document), e.p)
      embed(s, e.p)
      return s
    case 'saved':
      save(s, e.n, e.date, String(e.p.document), e.p)
      return s
    case 'commented': {
      const id = Number(e.p.comment)
      const version = String(e.p.version)
      const v = s.versions.get(version)
      if (!v) {
        throw new Error(`document: entry ${e.n} comments on ${version}, which the versions do not hold`)
      }
      if (s.comments.has(id)) {
        throw new Error(`document: entry ${e.n} makes comment ${id}, which is already there`)
      }
      const quote = text(e.p.quote)
      const anchor = e.p.anchor ?? null
      if (quote === '') {
        throw new Error(`document: entry ${e.n} quotes nothing in comment ${id}`)
      }
      if (anchor !== null && quote === null) {
        throw new Error(`document: entry ${e.n} anchors comment ${id}, which quotes nothing`)
      }
      s.comments.set(id, {
        id, version, author: e.actor, at: e.date, quote, anchor, text: committed(e.p.text, e.n, String(id)), resolved: false, circle: v.circle,
      })
      return s
    }
    case 'adopted':
      adopt(s, e.n, e.date, e.p)
      return s
    case 'generated': {
      const document = String(e.p.document)
      const g = s.generated.get(document)
      if (!g) {
        throw new Error(`document: entry ${e.n} generates ${document}, which is not generated from policies`)
      }
      if (e.p.update !== null && e.p.update !== undefined) {
        append(s, e.n, e.actor, e.date, document, e.p)
      }
      save(s, e.n, e.date, document, e.p)
      const generation = { document, version: String(e.p.version), motion: String(e.p.motion), day: String(e.p.reads), circle: held(s, document, e.n, 'generates').circle }
      if (s.generations.has(cited(generation))) {
        throw new Error(`document: entry ${e.n} has ${generation.version} cite ${generation.motion} again`)
      }
      s.generations.set(cited(generation), generation)
      adopt(s, e.n, e.date, e.p)
      embed(s, e.p)
      return s
    }
    case 'erased':
      for (const [id, c] of s.comments) {
        if (c.author === e.author) {
          s.comments.set(id, { ...c, text: { ...c.text, commitment: null } })
        }
      }
      return s
  }
}

// The state the log's founding, its first entry, carries, as evolve
// holds it, each row as its table held it but a version's canonical
// form, hash and plain text, a comment's text the commitment the founding
// keeps; none for any other entry.
export function carried(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const s = empty()
  for (const r of rows('document.document')) {
    s.documents.set(String(r.id), { id: String(r.id), title: String(r.title), circle: String(r.circle), embeds: Array.isArray(r.embeds) ? r.embeds.map(String) : [] })
  }
  for (const r of rows('document.update')) {
    s.updates.set(Number(r.n), {
      n: Number(r.n), receipt: Number(r.receipt), document: String(r.document), author: text(r.author), at: String(r.at), bytes: hex(r.bytes), circle: String(r.circle),
    })
  }
  for (const r of rows('document.version')) {
    s.versions.set(String(r.id), {
      id: String(r.id), document: String(r.document), n: Number(r.n), saved: String(r.saved), snapshot: hex(r.snapshot),
      frontier: json(r.frontier), vv: json(r.vv), circle: String(r.circle),
    })
  }
  for (const r of rows('document.comment')) {
    const id = Number(r.id)
    s.comments.set(id, {
      id, version: String(r.version), author: String(r.author), at: String(r.at), quote: text(r.quote), anchor: json(r.anchor),
      text: committed(r.text, entry.n, String(id)), resolved: r.resolved === true, circle: String(r.circle),
    })
  }
  for (const r of rows('document.adoption')) {
    s.adoptions.set(Number(r.n), {
      n: Number(r.n), receipt: Number(r.receipt), document: String(r.document), version: String(r.version), base: text(r.base),
      adopted: String(r.adopted), circle: String(r.circle),
    })
  }
  for (const r of rows('document.generation')) {
    const g = { document: String(r.document), version: String(r.version), motion: String(r.motion), day: String(r.day), circle: String(r.circle) }
    s.generations.set(cited(g), g)
  }
  for (const r of rows('document.generated')) {
    s.generated.set(String(r.document), { document: String(r.document), circle: String(r.circle), template: json(r.template) })
  }
  return s
}

// The authors whose `profile` data entry `entry` erased, each `$erasure`
// its payload keeps naming one as its subject, as `cella.fold_erasures`
// reads them.
export function erased(entry: Entry): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('profile')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The state a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it, a
// document another slice's entry starts by the creation `started` reads
// from it. An entry's erasures follow its event, as its folds are
// followed by them.
export function replay(entries: Iterable<Entry>, started?: (entry: Entry) => Record<string, unknown> | null): Evolved {
  let state = empty()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, started)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state = evolve(state, e)
    }
    for (const author of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, author })
    }
  }
  return state
}


// What a write of a document's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the document shown by `evolve`, the same evolve replay
// equality holds equal to the folds: Save version, the next version,
// numbered after the latest, saved that day, named by the draft's hash as
// the page read it, since the database computes a version's hash and
// evolve holds none, and not adopted. A generated document's version,
// refused by hand, is predicted by none, and so are an adoption, which
// the motion adopting it carries out on the motion's page, an edit, which
// the editor draws as it is typed, a comment and a create. The server's
// guard still decides whether the write may be made.
export function intended<T extends Page>(action: string, s: T, by: { actor: string; day: string; fields: Record<string, string | string[]> }): T | null {
  if (action !== 'version' || s.generated) {
    return null
  }
  // The document as evolve holds it: its versions, by their numbers, in
  // no circle and with no snapshot, which saving the next reads none of.
  const shown = empty()
  shown.documents.set(s.id, { id: s.id, title: s.title, circle: '', embeds: [] })
  for (const v of s.versions) {
    shown.versions.set(v.id, { id: v.id, document: s.id, n: v.n, saved: v.saved, snapshot: '', frontier: null, vv: null, circle: '' })
  }
  const n = Math.max(0, ...s.versions.map((v) => v.n)) + 1
  let saved: VersionRow | undefined
  try {
    const e = event({ n: 0, op: 'document:document:version', actor: by.actor, date: by.day, payload: { document: s.id, n, snapshot: '', frontier: null, vv: null }, v: versions })!
    saved = evolve(shown, e).versions.get(`${s.id}@${n}`)
  } catch {
    return null
  }
  if (!saved) {
    return null
  }
  return { ...s, versions: [{ id: saved.id, n: saved.n, saved: saved.saved, hash: s.hash, adopted: false }, ...s.versions] }
}
