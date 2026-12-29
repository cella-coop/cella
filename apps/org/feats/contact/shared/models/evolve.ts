import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { stages, type Contact, type Kind, type Stage } from './contact.ts'

// A contact's state evolved from its domain events (architecture/record-changes.md,
// "Domain events over time"): a contact added under its id with the
// fields its entry names, each later write setting the fields it names
// and leaving the rest as they were, an archive and an erase archiving
// it, its personal values as the commitments the log keeps. Its body,
// which a body's save folds apart, and its circle, the assembly's, its
// evolve leaves out. The folds stay the authority: its test holds a log
// folded by them and replayed by this evolve equal, contact by contact,
// as every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A personal value of the contact as the log committed to it, by the
// entry that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// The contact's fields registered as personal data, of class `contact`
// (`003-personal.sql`).
export const personals = ['name', 'email', 'phone', 'address'] as const
export type Personal = (typeof personals)[number]

// A contact as evolve makes it from the log: as `contact.contact` holds
// it, but its body and its circle, each personal value as the commitment
// its column holds now; and every commitment an entry made to one of
// them, a value it replaced too, as the fold keeps them all, those an
// erasure took gone.
export interface Evolved {
  id: string
  kind: Kind
  person: string | null
  name: Committed | null
  form: string | null
  email: Committed | null
  phone: Committed | null
  address: Committed | null
  parent: string | null
  tags: string[]
  client: Stage | null
  archived: boolean
  commitments: { field: Personal; n: number; commitment: string }[]
}

// Contact's domain events, each an entry of one of its commands read as
// its folds read it: an add, an update or an archive, the fields its
// entry names at the values it keeps; an erase, which archives the
// person. An erasure of a contact's `contact` data takes its
// commitments, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'added'; n: number; contact: string; fields: string[]; values: Record<string, unknown> }
  | { type: 'set'; n: number; contact: string; fields: string[]; values: Record<string, unknown> }
  | { type: 'archived'; n: number; contact: string }
  | { type: 'erased'; n: number; contact: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { added: 1, set: 1, archived: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`contact: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

const committed = (value: unknown, n: number, id: string, what: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as Partial<Commitment>).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`contact: entry ${n} keeps the ${what} of ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// The domain event an entry of the log is, or null for one that changes
// no contact's row: a body's save, or another feat's.
export function event(entry: Entry): Event | null {
  const p = entry.payload
  const contact = String(p.contact)
  const fields = Array.isArray(p.fields) ? p.fields.map(String) : []
  const values = (p.values ?? {}) as Record<string, unknown>
  switch (entry.op) {
    case 'contact:contact:add':
      return { type: 'added', n: entry.n, contact, fields, values }
    case 'contact:contact:update':
    case 'contact:contact:archive':
      return { type: 'set', n: entry.n, contact, fields, values }
    case 'contact:contact:erase':
      return { type: 'archived', n: entry.n, contact }
    default:
      return null
  }
}

// The contact with the fields an entry names set to the values it keeps,
// as `contact.fold_set` sets them: a personal one as its commitment,
// recorded beside those before it; a field it does not name as it was.
function set(s: Evolved, n: number, fields: string[], values: Record<string, unknown>): Evolved {
  const next: Evolved = { ...s, commitments: [...s.commitments] }
  for (const field of fields) {
    const v = values[field]
    switch (field) {
      case 'name':
      case 'email':
      case 'phone':
      case 'address': {
        const c = committed(v, n, s.id, field)
        next[field] = c
        if (c?.commitment && !next.commitments.some((k) => k.field === field && k.n === n && k.commitment === c.commitment)) {
          next.commitments.push({ field, n, commitment: c.commitment })
        }
        break
      }
      case 'kind':
        next.kind = text(v) as Kind
        break
      case 'tags':
        next.tags = Array.isArray(v) ? v.map(String) : []
        break
      case 'archived':
        if (typeof v !== 'boolean') {
          throw new Error(`contact: entry ${n} sets ${s.id} archived as ${JSON.stringify(v)}, not as true or false`)
        }
        next.archived = v
        break
      case 'person':
      case 'form':
      case 'parent':
        next[field] = text(v)
        break
      case 'client':
        next.client = text(v) as Stage | null
        break
      default:
        throw new Error(`contact: entry ${n} sets the ${field} of ${s.id}, which no contact has`)
    }
  }
  return next
}

// What `contact.person_is_core` and its CHECK hold of a contact: a
// person naming their core person and keeping no name, email or phone of
// their own, a company naming no person and keeping its name, and no
// contact its own parent. Each says how a fold refuses an entry breaking
// it and how its trigger refuses a write that would.
const holds: { broken: (s: Evolved) => boolean; folded: (s: Evolved, n: number) => string; refused: (s: Evolved) => string }[] = [
  {
    broken: (s) => s.kind === 'person' && s.person === null,
    folded: (s, n) => `contact: entry ${n} makes ${s.id} a person contact naming no person`,
    refused: (s) => `${s.id} is a person contact naming no person: name them by the address they are known by`,
  },
  {
    broken: (s) => s.kind === 'person' && Boolean(s.name || s.email || s.phone),
    folded: (s, n) => `contact: entry ${n} gives ${s.id} a name, email or phone, which a person keeps in core person`,
    refused: (s) => `${s.id} is a person: their name, email and phone are core person's, which they keep by their profile`,
  },
  {
    broken: (s) => s.kind === 'company' && s.person !== null,
    folded: (s, n) => `contact: entry ${n} makes ${s.id} a company naming a person`,
    refused: (s) => `${s.id} is a company, which is no person: leave its person empty`,
  },
  {
    broken: (s) => s.kind === 'company' && !s.name,
    folded: (s, n) => `contact: entry ${n} leaves ${s.id} a company with no name`,
    refused: (s) => `${s.id} is a company with no name: give it one`,
  },
  {
    broken: (s) => s.parent === s.id,
    folded: (s, n) => `contact: entry ${n} makes ${s.id} its own parent`,
    refused: (s) => `${s.id} cannot be its own parent: name another company, or none`,
  },
]

// Why a write leaving a contact so would be refused, in its trigger's
// words, or null where it holds: what a handler refuses before it
// appends.
export function breaks(s: Evolved): string | null {
  return holds.find((h) => h.broken(s))?.refused(s) ?? null
}

// The contact after an event, from the one before it: an add from none,
// of the kind, person and name its entry keeps, `company` where it names
// no kind, then the fields it names; a set, of a contact there, the
// fields it names; an archive or erase of one there, archiving it; an
// erasure taking its commitments. An add or a set leaving the contact
// breaking what contact holds is refused, as the fold refuses it.
export function evolve(s: Evolved | null, e: Event): Evolved {
  const next = step(s, e)
  const broken = e.type === 'added' || e.type === 'set' ? holds.find((h) => h.broken(next)) : undefined
  if (broken) {
    throw new Error(broken.folded(next, e.n))
  }
  return next
}

// The contact after an event, as `evolve` makes it but unjudged by what
// contact holds, which a handler judges in its trigger's words
// (`breaks`) before it appends.
export function step(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'added') {
    if (s) {
      throw new Error(`contact: entry ${e.n} adds ${e.contact}, which is already there`)
    }
    const name = committed(e.values.name, e.n, e.contact, 'name')
    const made: Evolved = {
      id: e.contact,
      kind: (text(e.values.kind) ?? 'company') as Kind,
      person: text(e.values.person),
      name,
      form: null,
      email: null,
      phone: null,
      address: null,
      parent: null,
      tags: [],
      client: null,
      archived: false,
      commitments: name?.commitment ? [{ field: 'name', n: e.n, commitment: name.commitment }] : [],
    }
    return set(made, e.n, e.fields, e.values)
  }
  if (!s) {
    throw new Error(`contact: entry ${e.n} has ${e.contact} ${e.type}, which the contacts do not hold`)
  }
  switch (e.type) {
    case 'set':
      return set(s, e.n, e.fields, e.values)
    case 'archived':
      return { ...s, archived: true }
    case 'erased': {
      const taken = (c: Committed | null) => c && { ...c, commitment: null }
      return { ...s, name: taken(s.name), email: taken(s.email), phone: taken(s.phone), address: taken(s.address), commitments: [] }
    }
  }
}

// The contacts the log's founding, its first entry, carries, as evolve
// holds them, each as `contact.contact` held it but its body and circle,
// each personal value the commitment the founding keeps; none for any
// other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'contact.contact')?.rows ?? []).map((r) => {
    const id = String(r.id)
    const c = Object.fromEntries(personals.map((f) => [f, committed(r[f], entry.n, id, f)])) as Record<Personal, Committed | null>
    return {
      id,
      kind: String(r.kind) as Kind,
      person: text(r.person),
      name: c.name,
      form: text(r.form),
      email: c.email,
      phone: c.phone,
      address: c.address,
      parent: text(r.parent),
      tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
      client: text(r.client) as Stage | null,
      archived: r.archived === true,
      commitments: personals.flatMap((field) => (c[field]?.commitment ? [{ field, n: entry.n, commitment: c[field].commitment }] : [])),
    }
  })
}

// The contacts whose `contact` data entry `entry` erased, each
// `$erasure` its payload keeps naming one as its subject, as
// `cella.fold_erasures` reads them.
export function erased(entry: Entry): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('contact')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The contacts a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the contact it names. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.contact, evolve(state.get(e.contact) ?? null, e))
    }
    for (const id of erased(entry)) {
      const s = state.get(id)
      if (s) {
        state.set(id, evolve(s, { type: 'erased', n: entry.n, contact: id }))
      }
    }
  }
  return state
}

// What a write of a contact's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the contact shown by `evolve`, the same evolve replay
// equality holds equal to the folds: Set role, `update` of the `client`
// field alone, the stage its form names, or none for its empty choice;
// Archive, the contact archived. A stage no role has is predicted by
// none, as the server refuses it. Its personal values, which evolve
// holds as commitments, and its body and threads stay the page's, which
// neither write changes. The add, the erase and a body's save are
// predicted by none. The server's guard still decides whether the write
// may be made.
const ops: Record<string, string> = { client: 'contact:contact:update', archive: 'contact:contact:archive' }

function payload(action: string, s: Contact, fields: Record<string, string | string[]>): Record<string, unknown> | null {
  if (action === 'archive') {
    return { contact: s.id, fields: ['archived'], values: { archived: true } }
  }
  if (action === 'client') {
    const typed = String(fields.client ?? '')
    const client = typed ? stages.find((x) => x === typed) : null
    return client === undefined ? null : { contact: s.id, fields: ['client'], values: { client } }
  }
  return null
}

export function intended<T extends Contact>(action: string, s: T, by: { actor: string; day: string; fields: Record<string, string | string[]> }): T | null {
  const p = ops[action] ? payload(action, s, by.fields) : null
  if (!p) {
    return null
  }
  // The contact as evolve holds it, its personal values none: a company
  // keeps a name, which evolve holds it to, standing for the one read.
  const shown: Evolved = {
    id: s.id,
    kind: s.kind,
    person: s.person,
    name: s.kind === 'company' ? { commitment: null, n: 0 } : null,
    form: s.form,
    email: null,
    phone: null,
    address: null,
    parent: s.parent,
    tags: s.tags,
    client: s.client,
    archived: s.archived,
    commitments: [],
  }
  let next: Evolved
  try {
    next = evolve(shown, event({ n: 0, op: ops[action]!, actor: by.actor, date: by.day, payload: p, v: versions })!)
  } catch {
    return null
  }
  return { ...s, client: next.client, archived: next.archived }
}
