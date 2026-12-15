import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { types, type Value } from './field.ts'

// Field's state evolved from its domain events (architecture.md, "Replay
// equality"): a field defined under the id its entry names, by the
// entry's actor on its day, and each fill of a field on a record, under
// the id its entry names, a value of null clearing it. A field never
// changes once defined, and a fill is never changed: the next one
// replaces it. Neither holds a personal value, so no erasure takes from
// them. The folds stay the authority: its test holds a log folded by them
// and replayed by this evolve equal, field by field and fill by fill, as
// every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A field as `field.field` holds it.
export interface FieldRow {
  id: string
  circle: string
  kind: string
  name: string
  type: string
  definer: string
  defined: string
}

// A fill as `field.value` holds it, its value null for none.
export interface ValueRow {
  id: string
  field: string
  record: string
  circle: string
  value: Value
}

// Field's state: its fields and its fills, each by id.
export interface Evolved {
  fields: Map<string, FieldRow>
  values: Map<string, ValueRow>
}

// Field's domain events, each an entry of one of its commands read as its
// folds read it: a define's definer is the entry's actor and its day the
// entry's date; a fill's value is null where its entry's is null.
export type Event = { type: 'defined'; n: number; field: FieldRow } | { type: 'filled'; n: number; fill: ValueRow }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { defined: 1, filled: 1 } as const satisfies Versions<Event>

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
    throw new Error(`field: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// A value the fold writes to a column that takes no null, as its text.
const named = (v: unknown, n: number, what: string): string => {
  if (v === null || v === undefined) {
    throw new Error(`field: entry ${n} names no ${what}`)
  }
  return String(v)
}

// A value as the fold writes it: none for JSON's null.
const valued = (v: unknown): Value => (v === undefined || v === null ? null : (v as Value))

// The domain event an entry of the log is, or null for one that changes
// no field and no fill: another feat's.
export function event(entry: Entry): Event | null {
  const p = entry.payload
  if (entry.op === 'field:field:define') {
    return {
      type: 'defined',
      n: entry.n,
      field: {
        id: named(p.field, entry.n, 'field'),
        circle: named(p.circle, entry.n, 'circle'),
        kind: named(p.kind, entry.n, 'kind'),
        name: named(p.name, entry.n, 'name'),
        type: named(p.type, entry.n, 'type'),
        definer: entry.actor,
        defined: entry.date,
      },
    }
  }
  if (entry.op === 'field:value:fill') {
    return {
      type: 'filled',
      n: entry.n,
      fill: {
        id: named(p.filled, entry.n, 'fill'),
        field: named(p.field, entry.n, 'field'),
        record: named(p.record, entry.n, 'record'),
        circle: named(p.circle, entry.n, 'circle'),
        value: valued(p.value),
      },
    }
  }
  return null
}

// What `field.field`'s checks hold of a field: a circle, a kind as a Ref
// names it, a name not blank of at most 80 characters and a type of
// core's. Each says how a fold refuses an entry breaking it and how a
// define refuses a write that would, in `field.defines`' words.
const holds: { broken: (f: FieldRow) => boolean; folded: (f: FieldRow, n: number) => string; refused: string }[] = [
  {
    broken: (f) => !/\S/.test(f.circle),
    folded: (f, n) => `field: entry ${n} defines ${f.id} in no circle`,
    refused: 'a field is defined in a circle: name the circle whose records show it',
  },
  {
    broken: (f) => !/^[a-z][a-z0-9-]{0,39}$/.test(f.kind),
    folded: (f, n) => `field: entry ${n} defines ${f.id} on ${JSON.stringify(f.kind)}, no kind a Ref names`,
    refused: 'a field is on a kind of records: name it as a Ref does, tasks',
  },
  {
    broken: (f) => !/\S/.test(f.name) || f.name.length > 80,
    folded: (f, n) => `field: entry ${n} defines ${f.id} named ${JSON.stringify(f.name)}, blank or longer than 80 characters`,
    refused: 'a field has a name of at most 80 characters: give it one',
  },
  {
    broken: (f) => !(types as readonly string[]).includes(f.type),
    folded: (f, n) => `field: entry ${n} defines ${f.id} of the type ${JSON.stringify(f.type)}, not one of core's`,
    refused: 'a field is of one of core\'s types: text, number, money, date or ref',
  },
]

// Why a define leaving a field so would be refused, or null where it
// holds: what a define refuses before it writes.
export function breaks(f: FieldRow): string | null {
  return holds.find((h) => h.broken(f))?.refused ?? null
}

// The state after an event, as `evolve` makes it but unjudged by what
// `field.field` holds, which a define judges (`breaks`) before it writes,
// and by whether a fill's field is there, which its key holds as the
// append writes it: a define adds its field, a fill its fill, each from
// none.
export function step(s: Evolved, e: Event): Evolved {
  if (e.type === 'defined') {
    if (s.fields.has(e.field.id)) {
      throw new Error(`field: entry ${e.n} defines ${e.field.id}, which is already there`)
    }
    return { fields: new Map(s.fields).set(e.field.id, e.field), values: s.values }
  }
  if (s.values.has(e.fill.id)) {
    throw new Error(`field: entry ${e.n} fills ${e.fill.id}, which is already there`)
  }
  return { fields: s.fields, values: new Map(s.values).set(e.fill.id, e.fill) }
}

// The state after an event, from the one before it: a define adds the
// field its entry names, refused where it breaks what `field.field`
// holds, as its checks refuse it; a fill adds its fill, refused where its
// field is not there, as its key refuses it. A field or a fill already
// there is refused too, as its key refuses it.
export function evolve(s: Evolved, e: Event): Evolved {
  if (e.type === 'defined') {
    const broken = holds.find((h) => h.broken(e.field))
    if (broken) {
      throw new Error(broken.folded(e.field, e.n))
    }
  } else if (!s.fields.has(e.fill.field)) {
    throw new Error(`field: entry ${e.n} fills ${e.fill.field}, which no define made`)
  }
  return step(s, e)
}

// A JSON value as the founding carries it, as its text, or as the entry
// keeps it.
const json = (v: unknown): Value => valued(typeof v === 'string' ? JSON.parse(v) : v)

// The fields and fills the log's founding, its first entry, carries, as
// evolve holds them, each as its table held it, a fill's value carried as
// its text; none for any other entry.
export function carried(entry: Entry): Evolved {
  const fields = new Map<string, FieldRow>()
  const values = new Map<string, ValueRow>()
  if (entry.n !== 1) {
    return { fields, values }
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  for (const r of rows('field.field')) {
    const id = String(r.id)
    fields.set(id, { id, circle: String(r.circle), kind: String(r.kind), name: String(r.name), type: String(r.type), definer: String(r.definer), defined: String(r.defined) })
  }
  for (const r of rows('field.value')) {
    const id = String(r.id)
    values.set(id, { id, field: String(r.field), record: String(r.record), circle: String(r.circle), value: json(r.value) })
  }
  return { fields, values }
}

// The fields and fills a log's settled entries make, in order: from the
// rows its founding carried, each define and fill upcast from the version
// its entry was written at to the latest and evolved.
export function replay(entries: Iterable<Entry>): Evolved {
  let state: Evolved = { fields: new Map(), values: new Map() }
  for (const entry of entries) {
    const c = carried(entry)
    if (c.fields.size || c.values.size) {
      state = { fields: new Map([...state.fields, ...c.fields]), values: new Map([...state.values, ...c.values]) }
    }
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
