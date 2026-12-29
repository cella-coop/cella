import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// A file's state evolved from its domain events (architecture/record-changes.md,
// "Domain events over time"): a file stored under the id its entry names,
// of its class and about its subject, with its type and size, uploaded by
// the entry's actor on its day, by an upload or by the store an attaching
// graft's entry carries; the coop's own file with its name and the bytes
// its entry keeps, a personal file's name and bytes as the commitments
// the log keeps, an erasure of its class about its subject taking them.
// A file's hash, which the database computes from its bytes, evolve
// leaves out, holding the bytes it is computed from, and so it leaves to
// the fold the refusal of bytes hashing otherwise than their entry names;
// its circle, which no entry names, and its body, which `file:body:save`
// folds apart, it leaves out too. The folds stay the authority: its test
// holds a log folded by them and replayed by this evolve equal, row for
// row, as every e2e scenario folded holds its log (`_e2e/fold.ts`).

import { parts } from '@cella/org-blob/models'
import type { Class } from './file.ts'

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

// A personal file's name or bytes as the log committed to them, by the
// entry that did; its commitment null once an erasure took it, or where
// the log kept none.
export interface Committed {
  commitment: string | null
  n: number
}

// A file as evolve holds it, with its blob's name, type, size, bytes and
// day: the coop's own with its name and its bytes, in hex; a personal
// file with its name and bytes as their commitments.
// Not its hash, its circle or its body.
export interface Evolved {
  id: string
  blob: string
  class: Class
  subject: string | null
  name: string | Committed
  type: string
  size: number
  bytes: string | Committed | null
  uploader: string
  uploaded: string
}

// File's domain events: a file stored, by an upload or by the store an
// attaching graft's entry carries (`file.fold_storing`); an erasure of a
// subject's classes, which takes the commitments to their files' names
// and bytes, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'stored'; n: number; actor: string; date: string; p: Record<string, unknown> }
  | { type: 'erased'; n: number; subject: string; classes: string[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { stored: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`file: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// What an attaching graft's entry stored, as its fold hands it to
// `file.fold_storing`, or null for an entry that stores none.
export type Stores = (entry: Entry) => Record<string, unknown> | null

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

// Bytes in hex, lower case: from the base64 an upload's entry keeps them
// in, as `decode(…, 'base64')` reads them.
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
    throw new Error(`file: entry ${n} keeps the ${what} of ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: c, n }
}

const classed = (v: unknown, n: number, id: string): Class => {
  const c = String(v) as Class
  if (!(c in parts)) {
    throw new Error(`file: entry ${n} stores ${id} of class ${v ?? 'none named'}, which no part keeps`)
  }
  return c
}

// The domain event an entry of the log is, or null for one that stores
// no file: another feat's, or one whose store `storing` names none.
export function event(entry: Entry, storing: Stores = () => null): Event | null {
  const { n, actor, date, payload: p } = entry
  if (entry.op === 'file:file:upload') {
    return { type: 'stored', n, actor, date, p }
  }
  const stored = storing(entry)
  return stored ? { type: 'stored', n, actor, date, p: stored } : null
}

// The file an entry stores, as `file.fold_storing` stores it.
function store(n: number, actor: string, date: string, p: Record<string, unknown>): Evolved {
  const id = String(p.file)
  const c = classed(p.class, n, id)
  const row = { id, blob: String(p.blob), class: c, type: String(p.type), size: Number(p.size), uploader: actor, uploaded: date }
  if (c === 'none') {
    return { ...row, subject: null, name: String(p.name), bytes: fromBase64(String(p.bytes)) }
  }
  return { ...row, subject: text(p.subject), name: committed(p.name, n, 'name', id), bytes: committed(p.hash, n, 'bytes', id) }
}

const taken = (c: Committed): Committed => ({ ...c, commitment: null })

// The state after an event, from the one before it, as the event's fold
// writes it; a fresh state, the one before it unchanged.
export function evolve(before: Map<string, Evolved>, e: Event): Map<string, Evolved> {
  const s = new Map(before)
  switch (e.type) {
    case 'stored': {
      const f = store(e.n, e.actor, e.date, e.p)
      if (s.has(f.id)) {
        throw new Error(`file: entry ${e.n} stores ${f.id}, which is already there`)
      }
      s.set(f.id, f)
      return s
    }
    case 'erased':
      for (const [id, f] of s) {
        if (f.class !== 'none' && f.subject === e.subject && e.classes.includes(f.class)) {
          s.set(id, {
            ...f,
            name: typeof f.name === 'string' ? f.name : taken(f.name),
            bytes: f.bytes && typeof f.bytes !== 'string' ? taken(f.bytes) : f.bytes,
          })
        }
      }
      return s
  }
}

// The files the log's founding, its first entry, carries, each with the
// blob it points at from its class's part, as
// evolve holds them: the coop's own with their name and bytes, a personal
// one's name and bytes the commitments the founding keeps; none for any
// other entry.
export function carried(entry: Entry): Map<string, Evolved> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const s = new Map<string, Evolved>()
  const blobs = new Map(
    Object.values(parts).flatMap((part) => (tables.find((t) => t.table === `blob.${part}`)?.rows ?? []).map((r) => [String(r.id), r] as const)),
  )
  for (const f of tables.find((t) => t.table === 'file.file')?.rows ?? []) {
    const id = String(f.id)
    const r = blobs.get(String(f.blob))
    if (!r) {
      throw new Error(`file: the founding carries ${id}, pointing at ${f.blob}, which it does not carry`)
    }
    const c = classed(f.class, entry.n, id)
    const row = { id, blob: String(f.blob), class: c, subject: text(f.subject), type: String(r.type), size: Number(r.size), uploader: String(f.uploader), uploaded: String(r.uploaded) }
    s.set(
      id,
      c === 'none'
        ? { ...row, name: String(r.name), bytes: r.bytes === null || r.bytes === undefined ? null : hex(r.bytes) }
        : { ...row, name: committed(r.name, entry.n, 'name', id), bytes: committed(r.bytes, entry.n, 'bytes', id) },
    )
  }
  return s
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

// The files a log's settled entries make, in order: from the files its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it, a file an
// attaching graft's entry stores by the store `storing` reads from it. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>, storing?: Stores): Map<string, Evolved> {
  let state = new Map<string, Evolved>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, storing)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state = evolve(state, e)
    }
    for (const { subject, classes } of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, subject, classes })
    }
  }
  return state
}
