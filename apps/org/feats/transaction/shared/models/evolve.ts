import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Side } from './transaction.ts'

// The journal's state evolved from its domain events (architecture.md,
// "Domain events over time"): each entry posted under the id its payload
// names, the journal's next, with the date, label, currency and lines it
// keeps, a correction naming what it corrects; a person's line with no
// amount, its figure the commitment the log keeps. A write a graft folds
// posts through `transaction.fold_record` as this feat's own do, and its
// entry is read by `posted`, which the caller hands replay. An entry's
// receipt, which its fold reads from the log's row and no payload names,
// its body, which a body's save folds apart, and its circle, the
// assembly's, evolve leaves out. The folds stay the authority: its test
// holds a log folded by them and replayed by this evolve equal, entry by
// entry, as every e2e scenario folded holds its log (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it: `v` the version of each
// domain event its op makes, as the notary stamped it when it was
// appended (`$v`).
export interface Logged {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
  v: Readonly<Record<string, number>>
}

// A person's figure as the log committed to it, by the entry that did;
// its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// A line as evolve makes it: its amount in minor units, or, for a
// person's own figure, as the commitment the log keeps.
export interface EvolvedLine {
  n: number
  account: string
  side: Side
  amount: number | Committed | null
  person: string | null
}

// An entry as `transaction.entry` holds it, but its receipt, body and
// circle, with its lines as `transaction.line` holds them.
export interface Evolved {
  id: string
  date: string
  label: string
  corrects: string | null
  currency: string
  lines: EvolvedLine[]
}

// A commitment the fold applied to a line's amount
// (`transaction.line.amount`), by its subject, the person, and the entry
// of the log that made it.
export interface Kept {
  subject: string
  n: number
  commitment: string
}

// The journal evolve makes: its entries by id, its counter's last number,
// as `transaction.journal` holds it, and the commitments to its persons'
// figures, those an erasure took gone.
export interface Journal {
  entries: Map<string, Evolved>
  last: number
  commitments: Kept[]
}

// What a write a graft folds posted, as `transaction.fold_record` reads
// it: the id the entry names and its posting, `{date, label, currency,
// lines}`; null for an entry that posts nothing.
export type Posting = (entry: Logged) => { entry: string; posting: Record<string, unknown> } | null

// The journal's domain events: an entry posted, by this feat's post, pay
// or adjust or by a graft's write, a correction naming the entry it
// corrects; and an erasure of a person's `books` data, which takes the
// commitments to their figures, as its fold takes them
// (`cella.fold_erasures`).
export type Event =
  | { type: 'posted'; n: number; entry: string; posting: Record<string, unknown>; corrects: string | null }
  | { type: 'erased'; n: number; person: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { posted: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Logged, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

// The journal's next id after `last`, as `transaction.numbers` makes it.
export const following = (last: number) => `je-${String(last + 1).padStart(4, '0')}`

const committed = (value: unknown, n: number, id: string, person: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as { $commit?: unknown }).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`transaction: entry ${n} keeps the figure of ${person} on ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

const minor = (v: unknown, n: number, id: string): number => {
  const m = Number(v)
  if (v === null || v === undefined || v === '' || !Number.isSafeInteger(m)) {
    throw new Error(`transaction: entry ${n} keeps a line of ${id} at ${JSON.stringify(v)}, not in minor units`)
  }
  return m
}

// The domain event an entry of the log is: this feat's post, pay or
// adjust, the entry its payload names, posted as it keeps it; a graft's
// write that posted, as `posted` reads it; null for one that posts
// nothing.
export function event(entry: Logged, posted?: Posting): Event | null {
  const p = entry.payload
  switch (entry.op) {
    case 'transaction:transaction:post':
    case 'transaction:transaction:pay':
    case 'transaction:transaction:adjust':
      return { type: 'posted', n: entry.n, entry: String(p.entry), posting: p, corrects: text(p.corrects) }
  }
  const made = posted?.(entry)
  return made ? { type: 'posted', n: entry.n, entry: made.entry, posting: made.posting, corrects: null } : null
}

// The journal after an event, from the one before it. A post makes the
// entry it names, as `transaction.fold_record` writes it, and refuses, as
// it and the journal's triggers refuse them, a posting with no label or
// lines, an id not the journal's next, a currency other than the base,
// a correction of an entry not there, and lines that do not balance,
// over two or more, a person's figure, posted on both sides, set apart.
// An erasure takes the commitments to the person's figures.
export function evolve(s: Journal, e: Event, base: string): Journal {
  if (e.type === 'erased') {
    const entries = new Map(s.entries)
    for (const [id, x] of s.entries) {
      if (x.lines.some((l) => l.person === e.person && l.amount !== null && typeof l.amount === 'object')) {
        entries.set(id, {
          ...x,
          lines: x.lines.map((l) => (l.person === e.person && l.amount !== null && typeof l.amount === 'object' ? { ...l, amount: { ...l.amount, commitment: null } } : l)),
        })
      }
    }
    return { ...s, entries, commitments: s.commitments.filter((k) => k.subject !== e.person) }
  }
  const { n, entry: id, posting: p } = e
  if (p.label === null || p.label === undefined || p.lines === null || p.lines === undefined) {
    throw new Error(`transaction: entry ${n} keeps no label and lines for ${id}, so no fold posts it`)
  }
  if (id !== following(s.last)) {
    throw new Error(`transaction: entry ${n} posts ${id}, which is not the journal's next entry, ${following(s.last)}`)
  }
  const currency = text(p.currency) ?? base
  if (currency !== base) {
    throw new Error(`transaction: entry ${n} posts ${id} in ${currency}: the journal is kept in the coop's base, ${base}`)
  }
  if (e.corrects !== null && !s.entries.has(e.corrects)) {
    throw new Error(`transaction: entry ${n} posts ${id} correcting ${e.corrects}, which the journal does not hold`)
  }
  const commitments = [...s.commitments]
  const lines = (p.lines as Record<string, unknown>[]).map((l, i): EvolvedLine => {
    const side = String(l.side)
    if (side !== 'debit' && side !== 'credit') {
      throw new Error(`transaction: entry ${n} posts a line of ${id} on ${side}, neither debit nor credit`)
    }
    const person = text(l.person)
    if (person === null) {
      return { n: i + 1, account: String(l.account), side, amount: minor(l.cents, n, id), person }
    }
    const c = committed(l.cents, n, id, person)
    if (c?.commitment && !commitments.some((k) => k.subject === person && k.n === n && k.commitment === c.commitment)) {
      commitments.push({ subject: person, n, commitment: c.commitment })
    }
    return { n: i + 1, account: String(l.account), side, amount: c, person }
  })
  const sum = (side: Side) => lines.reduce((t, l) => t + (l.side === side && typeof l.amount === 'number' ? l.amount : 0), 0)
  if (lines.length < 2 || sum('debit') !== sum('credit')) {
    throw new Error(`transaction: entry ${n} posts ${id}, which does not balance: ${lines.length} lines debit ${sum('debit')} and credit ${sum('credit')} cents`)
  }
  const made: Evolved = { id, date: String(p.date), label: String(p.label), corrects: e.corrects, currency, lines }
  return { entries: new Map(s.entries).set(id, made), last: s.last + 1, commitments }
}

// The journal the log's founding, its first entry, carries, as evolve
// holds it: each entry and its lines as `transaction.entry` and
// `transaction.line` held them, but an entry's receipt, body and circle,
// a person's figure the commitment the founding keeps, and the
// counter's last number; null for any other entry.
export function carried(entry: Logged): Journal | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const commitments: Kept[] = []
  const lines = new Map<string, EvolvedLine[]>()
  for (const r of rows('transaction.line')) {
    const id = String(r.entry)
    const person = text(r.person)
    let amount: EvolvedLine['amount'] = null
    if (person === null) {
      amount = r.amount === null || r.amount === undefined ? null : minor(r.amount, entry.n, id)
    } else {
      amount = committed(r.amount, entry.n, id, person)
      const hex = amount?.commitment
      if (hex && !commitments.some((k) => k.subject === person && k.commitment === hex)) {
        commitments.push({ subject: person, n: entry.n, commitment: hex })
      }
    }
    lines.set(id, [...(lines.get(id) ?? []), { n: Number(r.n), account: String(r.account), side: String(r.side) as Side, amount, person }])
  }
  const entries = new Map<string, Evolved>()
  for (const r of rows('transaction.entry')) {
    const id = String(r.id)
    entries.set(id, {
      id,
      date: String(r.date),
      label: String(r.label),
      corrects: text(r.corrects),
      currency: String(r.currency),
      lines: (lines.get(id) ?? []).sort((a, b) => a.n - b.n),
    })
  }
  const last = Number(rows('transaction.journal')[0]?.last ?? 0)
  return { entries, last, commitments }
}

// The persons whose `books` data entry `entry` erased, each `$erasure`
// its payload keeps naming one as its subject, as `cella.fold_erasures`
// reads them.
export function erased(entry: Logged): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('books')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The journal a log's settled entries make, in order: from the one its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on it. An entry's erasures follow
// its event, as its folds are followed by them. `base` is the coop's
// base currency, `cella.base()`; `posted` reads what a graft's write
// posted.
export function replay(entries: Iterable<Logged>, base: string, posted?: Posting): Journal {
  let state: Journal = { entries: new Map(), last: 0, commitments: [] }
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, posted)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state = evolve(state, e, base)
    }
    for (const person of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, person }, base)
    }
  }
  return state
}
