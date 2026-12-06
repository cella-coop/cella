import type { Kind, Stage } from './contact.ts'

// A contact's state evolved from its domain events (architecture.md,
// "Domain events over time"): a contact added under its id with the
// fields its entry names, each later write setting the fields it names
// and leaving the rest as they were, an archive and an erase archiving
// it, its personal values as the commitments the log keeps. Its body,
// which a body's save folds apart, and its circle, the assembly's, its
// evolve leaves out. The folds stay the authority: its test holds a log
// folded by them and replayed by this evolve equal, contact by contact,
// as every e2e scenario folded holds its log (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it.
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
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

// A contact as `contact.person_is_core` and its CHECK hold it: a person
// naming their core person and keeping no name, email or phone of their
// own, a company naming no person and keeping its name, and no contact
// its own parent; refused otherwise, as they refuse it.
function held(s: Evolved, n: number): Evolved {
  if (s.kind === 'person' && s.person === null) {
    throw new Error(`contact: entry ${n} makes ${s.id} a person contact naming no person`)
  }
  if (s.kind === 'person' && (s.name || s.email || s.phone)) {
    throw new Error(`contact: entry ${n} gives ${s.id} a name, email or phone, which a person keeps in core person`)
  }
  if (s.kind === 'company' && s.person !== null) {
    throw new Error(`contact: entry ${n} makes ${s.id} a company naming a person`)
  }
  if (s.kind === 'company' && !s.name) {
    throw new Error(`contact: entry ${n} leaves ${s.id} a company with no name`)
  }
  if (s.parent === s.id) {
    throw new Error(`contact: entry ${n} makes ${s.id} its own parent`)
  }
  return s
}

// The contact after an event, from the one before it: an add from none,
// of the kind, person and name its entry keeps, `company` where it names
// no kind, then the fields it names; a set, of a contact there, the
// fields it names; an archive or erase of one there, archiving it; an
// erasure taking its commitments.
export function evolve(s: Evolved | null, e: Event): Evolved {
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
    return held(set(made, e.n, e.fields, e.values), e.n)
  }
  if (!s) {
    throw new Error(`contact: entry ${e.n} has ${e.contact} ${e.type}, which the contacts do not hold`)
  }
  switch (e.type) {
    case 'set':
      return held(set(s, e.n, e.fields, e.values), e.n)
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
// founding carried, each event evolved on the contact it names. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const e = event(entry)
    if (e) {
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
