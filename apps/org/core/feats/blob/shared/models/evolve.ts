import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { largest, parts, type Class } from './blob.ts'

// Blob's state evolved from its domain events (architecture/getting-there.md, "Replay
// equality"): a blob stored under the id its entry names, by the entry's
// actor on its day, of its class and about its subject, with its type and
// size, by a host's write that stores one (`blob.fold_storing`) or by
// blob's own attach, which ties it to a record by its Ref, in the record's
// circle, under the attachment's id (`blob.fold_attaching`); the coop's
// own blob with its name and the bytes its entry keeps, a personal blob's
// name and bytes as the commitments the log keeps, an erasure of its
// class about its subject taking them. A blob's hash, which the database
// computes from its bytes, evolve leaves out, holding the bytes it is
// computed from, and so it leaves to the fold the refusal of bytes hashing
// otherwise than their entry names. The folds stay the authority: its test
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

// A personal value as the log keeps it: its commitment, in hex.
export interface Commitment {
  $commit: string
}

// A personal blob's name or bytes as the log committed to them, by the
// entry that did; its commitment null once an erasure took it, or where
// the log kept none.
export interface Committed {
  commitment: string | null
  n: number
}

// A blob as `blob.blob` holds it, but its hash: the coop's own with its
// name and its bytes, in hex; a personal blob with its name and bytes as
// their commitments.
export interface BlobRow {
  id: string
  class: Class
  subject: string | null
  name: string | Committed
  type: string
  size: number
  bytes: string | Committed | null
  uploader: string
  uploaded: string
}

// An attachment as `blob.attachment` holds it.
export interface AttachmentRow {
  id: string
  circle: string
  record: string
  blob: string
}

// Blob's state: its blobs and its attachments, each by id.
export interface Evolved {
  blobs: Map<string, BlobRow>
  attachments: Map<string, AttachmentRow>
}

// Blob's domain events: a blob a host's write stored (`hosted`), whose
// version the host's slice registers for its op, since its fold makes it;
// a blob stored and attached by blob's own command; an erasure of a
// subject's classes, which takes the commitments to their blobs' names
// and bytes, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'hosted'; n: number; blob: BlobRow }
  | { type: 'attached'; n: number; blob: BlobRow; attachment: AttachmentRow }
  | { type: 'erased'; n: number; subject: string; classes: string[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { hosted: 1, attached: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`blob: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// What a host's write stored of a blob, the payload it hands
// `blob.fold_storing`, read by blob's own keys, or of several, each such
// payload, one naming an attachment handed `blob.fold_attaching`, as a
// motion's proposal attaches its options' files; null for an entry that
// stores none. The shell that replays names the host's ops; blob names
// none of them.
export type Stores = (entry: Entry) => Record<string, unknown> | readonly Record<string, unknown>[] | null

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

// A value the fold writes to a column that takes no null, as its text.
const named = (v: unknown, n: number, what: string): string => {
  if (v === null || v === undefined) {
    throw new Error(`blob: entry ${n} names no ${what}`)
  }
  return String(v)
}

// Bytes in hex, lower case: from the base64 an entry keeps them in, as
// `decode(…, 'base64')` reads them.
const fromBase64 = (b64: string) =>
  Array.from(atob(b64), (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')

// Bytes in hex, from the `\x…` a founding carries them as.
const hex = (v: unknown) => String(v).replace(/^\\x/, '').toLowerCase()

// A personal value of entry `n` as `cella.commits` reads it: its
// commitment, none where the log keeps null, refused where it keeps it
// plain.
const committed = (value: unknown, n: number, what: string, id: string): Committed => {
  if (value === null || value === undefined) {
    return { commitment: null, n }
  }
  const c = (value as Partial<Commitment>).$commit
  if (typeof value !== 'object' || typeof c !== 'string') {
    throw new Error(`blob: entry ${n} keeps the ${what} of ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: c, n }
}

const classed = (v: unknown, n: number, id: string): Class => {
  const c = String(v) as Class
  if (!(c in parts)) {
    throw new Error(`blob: entry ${n} stores ${id} of class ${v ?? 'none named'}, which no part keeps`)
  }
  return c
}

// The blob a payload stores, as `blob.fold_storing` stores it: the coop's
// own with its name and the bytes its entry keeps in base64, none where it
// keeps none; a personal one with its name and bytes as their commitments.
function store(n: number, actor: string, date: string, p: Record<string, unknown>): BlobRow {
  const id = named(p.blob, n, 'blob')
  const c = classed(p.class, n, id)
  const row = { id, class: c, type: named(p.type, n, 'type'), size: Number(p.size), uploader: actor, uploaded: date }
  if (c === 'none') {
    return { ...row, subject: null, name: named(p.name, n, 'name'), bytes: typeof p.bytes === 'string' ? fromBase64(p.bytes) : null }
  }
  return { ...row, subject: text(p.subject), name: committed(p.name, n, 'name', id), bytes: committed(p.hash, n, 'bytes', id) }
}

// A blob stored and tied to the record its payload names, in that
// record's circle, under the attachment's id.
function tied(n: number, actor: string, date: string, p: Record<string, unknown>): Event {
  const blob = store(n, actor, date, p)
  return {
    type: 'attached',
    n,
    blob,
    attachment: { id: named(p.attachment, n, 'attachment'), circle: named(p.circle, n, 'circle'), record: named(p.record, n, 'record'), blob: blob.id },
  }
}

// The domain events an entry of the log is, none for one that stores no
// blob: another feat's, or one whose store `storing` names none; a host's
// write storing several, one each, a store naming an attachment tied as
// blob's own attach is.
export function events(entry: Entry, storing: Stores = () => null): Event[] {
  const { n, actor, date, payload: p } = entry
  if (entry.op === 'blob:attachment:attach') {
    return [tied(n, actor, date, p)]
  }
  const stored = storing(entry)
  const each = stored === null ? [] : Array.isArray(stored) ? stored : [stored as Record<string, unknown>]
  return each.map((x): Event => (x.attachment === undefined || x.attachment === null ? { type: 'hosted', n, blob: store(n, actor, date, x) } : tied(n, actor, date, x)))
}

// The domain event an entry of the log is, the first of its `events`, or
// null for one that stores no blob.
export function event(entry: Entry, storing: Stores = () => null): Event | null {
  return events(entry, storing)[0] ?? null
}

// What `blob.blob`'s checks hold of a blob: a name, a media type, a size
// of at most 10 MiB, its bytes that size, a subject for a personal class
// and none for the coop's own, and the coop's own blob's bytes, which its
// entry keeps. Each says how a fold refuses an entry breaking it and how a
// write refuses a blob that would. A personal blob's name and bytes stand
// as commitments, whose values the vault holds, so only a write judges
// them, by the name and bytes it is given.
const holds: { broken: (b: BlobRow) => boolean; folded: (b: BlobRow, n: number) => string; refused: string }[] = [
  {
    broken: (b) => typeof b.name === 'string' && b.name === '',
    folded: (b, n) => `blob: entry ${n} stores ${b.id} with no name`,
    refused: 'a file has a name: upload it with one',
  },
  {
    broken: (b) => !/^[a-z]+\/[a-z0-9.+-]+$/.test(b.type),
    folded: (b, n) => `blob: entry ${n} stores ${b.id} of the type ${JSON.stringify(b.type)}, no media type`,
    refused: 'a file is of a media type, as application/pdf: upload it with its own',
  },
  {
    broken: (b) => !(b.size > 0 && b.size <= largest),
    folded: (b, n) => `blob: entry ${n} stores ${b.id} of ${b.size} bytes, empty or more than 10 MiB`,
    refused: 'a file holds something, and at most 10 MiB: upload a smaller one',
  },
  {
    broken: (b) => typeof b.bytes === 'string' && b.bytes.length !== b.size * 2,
    folded: (b, n) => `blob: entry ${n} stores ${b.id} of ${b.size} bytes, holding ${(b.bytes as string).length / 2}`,
    refused: 'a file holds what its size says: upload it whole',
  },
  {
    broken: (b) => (b.class === 'none') !== (b.subject === null),
    folded: (b, n) => `blob: entry ${n} stores ${b.id} of class ${b.class} about ${b.subject ?? 'no one'}`,
    refused: 'a personal file concerns a person, and the coop\'s own no one: name its subject by its class',
  },
  {
    broken: (b) => b.class === 'none' && b.bytes === null,
    folded: (b, n) => `blob: entry ${n} stores ${b.id}, the coop's own, without its bytes`,
    refused: 'the coop\'s own file keeps its bytes in the log: store it by a write that logs them',
  },
]

// Why a write leaving a blob so would be refused, or null where it holds:
// what a write refuses before it stores.
export function breaks(b: BlobRow): string | null {
  return holds.find((h) => h.broken(b))?.refused ?? null
}

const taken = (c: Committed): Committed => ({ ...c, commitment: null })

// The state after an event, as `evolve` makes it but unjudged by what
// `blob.blob` holds, which a write judges (`breaks`) before it stores: a
// store adds its blob, an attach its blob and its attachment, each from
// none; an erasure takes the commitments of its subject's blobs of the
// classes it erased. A blob or an attachment already there, or a blob
// attached twice, is refused, as their keys refuse it.
export function step(s: Evolved, e: Event): Evolved {
  if (e.type === 'erased') {
    const blobs = new Map(s.blobs)
    for (const [id, b] of blobs) {
      if (b.class !== 'none' && b.subject === e.subject && e.classes.includes(b.class)) {
        blobs.set(id, {
          ...b,
          name: typeof b.name === 'string' ? b.name : taken(b.name),
          bytes: b.bytes && typeof b.bytes !== 'string' ? taken(b.bytes) : b.bytes,
        })
      }
    }
    return { blobs, attachments: s.attachments }
  }
  if (s.blobs.has(e.blob.id)) {
    throw new Error(`blob: entry ${e.n} stores ${e.blob.id}, which is already there`)
  }
  const blobs = new Map(s.blobs).set(e.blob.id, e.blob)
  if (e.type === 'hosted') {
    return { blobs, attachments: s.attachments }
  }
  if (s.attachments.has(e.attachment.id)) {
    throw new Error(`blob: entry ${e.n} attaches ${e.attachment.id}, which is already there`)
  }
  return { blobs, attachments: new Map(s.attachments).set(e.attachment.id, e.attachment) }
}

// The state after an event, from the one before it: a store or an attach
// refused where its blob breaks what `blob.blob` holds, as its checks and
// the fold refuse it; then as `step` makes it.
export function evolve(s: Evolved, e: Event): Evolved {
  if (e.type !== 'erased') {
    const broken = holds.find((h) => h.broken(e.blob))
    if (broken) {
      throw new Error(broken.folded(e.blob, e.n))
    }
  }
  return step(s, e)
}

// The blobs and attachments the log's founding, its first entry, carries,
// each blob from its class's part, as evolve holds them: the coop's own
// with their name and bytes, a personal one's name and bytes the
// commitments the founding keeps; null for any other entry.
export function carried(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const blobs = new Map<string, BlobRow>()
  for (const part of Object.values(parts)) {
    for (const r of rows(`blob.${part}`)) {
      const id = String(r.id)
      const c = classed(r.class, entry.n, id)
      const row = { id, class: c, subject: text(r.subject), type: String(r.type), size: Number(r.size), uploader: String(r.uploader), uploaded: String(r.uploaded) }
      blobs.set(
        id,
        c === 'none'
          ? { ...row, name: String(r.name), bytes: r.bytes === null || r.bytes === undefined ? null : hex(r.bytes) }
          : { ...row, name: committed(r.name, entry.n, 'name', id), bytes: committed(r.bytes, entry.n, 'bytes', id) },
      )
    }
  }
  const attachments = new Map<string, AttachmentRow>()
  for (const r of rows('blob.attachment')) {
    const id = String(r.id)
    attachments.set(id, { id, circle: String(r.circle), record: String(r.record), blob: String(r.blob) })
  }
  return { blobs, attachments }
}

// The classes of each subject entry `entry` erased, each `$erasure` its
// payload keeps, as `cella.fold_erasures` reads them.
export function erased(entry: Entry): { subject: string; classes: string[] }[] {
  const found: { subject: string; classes: string[] }[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.length) {
          found.push({ subject: e.subject, classes: e.erased })
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The blobs and attachments a log's settled entries make, in order: from
// those its founding carried, each event upcast from the version its entry
// was written at to the latest and evolved on the state before it, a blob
// a host's write stores by each store `storing` reads from its entry. An
// entry's erasures follow its event, as its folds are followed by them,
// each made at its latest.
export function replay(entries: Iterable<Entry>, storing?: Stores): Evolved {
  let state: Evolved = { blobs: new Map(), attachments: new Map() }
  for (const entry of entries) {
    state = carried(entry) ?? state
    for (const was of events(entry, storing)) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
    for (const { subject, classes } of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, subject, classes })
    }
  }
  return state
}
