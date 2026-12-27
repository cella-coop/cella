import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Timesheet's state evolved from its domain events (architecture/getting-there.md,
// "Replay equality"): an entry logged, opening its member's month in its
// circle, its minutes as the fold writes them and each commitment to them
// the log keeps; a correction keeping its commitment; a month submitted,
// keeping its first day, and approved by the entry's actor. Timesheet
// declares no lifecycle, so no step moves a month: evolve sets its days
// as its folds do, and refuses what its triggers refuse. An entry's body,
// which a body's save folds apart, its evolve leaves out. The folds stay
// the authority: its test holds a log folded by them and replayed by this
// evolve equal, entry by entry and month by month, as every e2e scenario
// folded holds its log (`_e2e/fold.ts`).

import type { Detail, State } from './timesheet.ts'

// An entry of the log, as evolve reads it: `v` the version of each
// domain event its op makes, as the notary stamped it when it was
// appended (`$v`).
export interface Settled {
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

// A commitment to an entry's minutes the log keeps, by the entry that
// made it.
export interface Committed {
  commitment: string
  n: number
}

// An entry as evolve makes it from the log: as `timesheet.entry` holds
// it, but its body, its minutes as the fold writes them, one for an entry
// logged, the least an entry holds, and none for one the founding carried
// or an erasure redacted; and each commitment to its minutes the fold
// applied, by its member, its log's and each correction's.
export interface Timed {
  circle: string
  id: string
  member: string
  day: string
  minutes: number | null
  billable: boolean
  note: string
  committed: Committed[]
}

// A member's month in a circle, as `timesheet.period` holds it.
export interface Month {
  circle: string
  member: string
  month: string
  submitted: string | null
  approved: string | null
  approver: string | null
}

// Timesheet's state: its entries by id, and its months by member, month
// and circle (`key`).
export interface Evolved {
  entries: Map<string, Timed>
  months: Map<string, Month>
}

// A month's key, its row's primary key.
export const key = (m: { member: string; month: string; circle: string }) => `${m.member} ${m.month} ${m.circle}`

// The month a day falls in, as `timesheet.month_of` names it.
const monthOf = (day: string) => day.slice(0, 7)

// Timesheet's domain events, each an entry of one of its commands read as
// its folds read it: a submission's and an approval's day are the entry's
// date, an approval's approver its actor. A correction that names no
// member, of no entry, changes nothing and is none. An erasure of a
// member's `payroll` data takes their minutes, as its fold takes them
// (`cella.fold_erasures`).
export type Event =
  | { type: 'logged'; n: number; entry: string; circle: string; member: string; day: string; minutes: Commitment; billable: boolean; note: string }
  | { type: 'corrected'; n: number; entry: string; member: string; minutes: Commitment }
  | { type: 'submitted'; n: number; member: string; month: string; circle: string; day: string }
  | { type: 'approved'; n: number; member: string; month: string; circle: string; day: string; approver: string }
  | { type: 'erased'; n: number; member: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { logged: 1, corrected: 1, submitted: 1, approved: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Settled, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`timesheet: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const committed = (value: unknown, n: number, id: string): Committed => {
  const hex = (value as Partial<Commitment> | null)?.$commit
  if (!value || typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`timesheet: entry ${n} keeps the minutes of entry ${id} as ${JSON.stringify(value)}, not as their commitment`)
  }
  return { commitment: hex, n }
}

// The domain event an entry of the log is, or null for one that changes
// no entry's or month's row: a body's save, or a correction of no entry.
export function event(entry: Settled): Event | null {
  const p = entry.payload
  const n = entry.n
  const period = { member: String(p.member), month: String(p.month), circle: String(p.circle) }
  switch (entry.op) {
    case 'timesheet:entry:log':
      return {
        type: 'logged',
        n,
        entry: String(p.entry),
        circle: String(p.circle),
        member: String(p.member),
        day: String(p.day),
        minutes: p.minutes as Commitment,
        billable: p.billable === true || p.billable === 'true',
        note: typeof p.note === 'string' ? p.note : '',
      }
    case 'timesheet:entry:correct':
      return typeof p.member === 'string' ? { type: 'corrected', n, entry: String(p.entry), member: p.member, minutes: p.minutes as Commitment } : null
    case 'timesheet:period:submit':
      return { type: 'submitted', n, ...period, day: entry.date }
    case 'timesheet:period:approve':
      return { type: 'approved', n, ...period, day: entry.date, approver: entry.actor }
    default:
      return null
  }
}

// The state after an event, from the one before it: a log makes its
// entry, its minutes one and their commitment kept, and its member's
// month in its circle where none is there, refused into an approved
// month as `timesheet.open_period` refuses it; a correction keeps its
// commitment on the entry, its minutes as they were; a submission makes
// the month or keeps its first day, refused on an approved one as
// `timesheet.stays_approved` refuses it; an approval sets the month's
// day and approver, refused on one approved already or not submitted, as
// that trigger refuses it; an erasure takes the member's minutes and
// their commitments. A log of an entry there and an event on an entry or
// a month not there are refused too, which the folds would pass over.
export function evolve(s: Evolved, e: Event): Evolved {
  const entries = new Map(s.entries)
  const months = new Map(s.months)
  switch (e.type) {
    case 'logged': {
      if (entries.has(e.entry)) {
        throw new Error(`timesheet: entry ${e.n} logs entry ${e.entry}, which is already there`)
      }
      const at = { member: e.member, month: monthOf(e.day), circle: e.circle }
      const m = months.get(key(at))
      if (m?.approved) {
        throw new Error(`timesheet: entry ${e.n}: the member's ${at.month} in ${at.circle} was approved on ${m.approved}: it takes no new entries`)
      }
      if (!m) {
        months.set(key(at), { ...at, submitted: null, approved: null, approver: null })
      }
      entries.set(e.entry, {
        circle: e.circle,
        id: e.entry,
        member: e.member,
        day: e.day,
        minutes: 1,
        billable: e.billable,
        note: e.note,
        committed: [committed(e.minutes, e.n, e.entry)],
      })
      return { entries, months }
    }
    case 'corrected': {
      const t = entries.get(e.entry)
      if (!t) {
        throw new Error(`timesheet: entry ${e.n} corrects entry ${e.entry}, which no log made`)
      }
      entries.set(e.entry, { ...t, committed: [...t.committed, committed(e.minutes, e.n, e.entry)] })
      return { entries, months }
    }
    case 'submitted': {
      const m = months.get(key(e))
      if (m?.approved) {
        throw new Error(`timesheet: entry ${e.n}: ${e.member}'s ${e.month} in ${e.circle} was approved on ${m.approved}`)
      }
      months.set(key(e), m ? { ...m, submitted: m.submitted ?? e.day } : { circle: e.circle, member: e.member, month: e.month, submitted: e.day, approved: null, approver: null })
      return { entries, months }
    }
    case 'approved': {
      const m = months.get(key(e))
      if (!m) {
        throw new Error(`timesheet: entry ${e.n} approves ${e.member}'s ${e.month} in ${e.circle}, which is not there`)
      }
      if (m.approved) {
        throw new Error(`timesheet: entry ${e.n}: ${e.member}'s ${e.month} in ${e.circle} was approved on ${m.approved}`)
      }
      if (!m.submitted) {
        throw new Error(`timesheet: entry ${e.n}: the member's ${e.month} in ${e.circle} is not submitted`)
      }
      months.set(key(e), { ...m, approved: e.day, approver: e.approver })
      return { entries, months }
    }
    case 'erased':
      for (const [id, t] of entries) {
        if (t.member === e.member) {
          entries.set(id, { ...t, minutes: null, committed: [] })
        }
      }
      return { entries, months }
  }
}

// The entries and months the log's founding, its first entry, carries,
// as evolve holds them, each as its table held it but an entry's body,
// its minutes none, as the fold writes a nullable number carried, and
// their commitment the one the founding keeps; none for any other entry.
export function carried(entry: Settled): Evolved {
  const state: Evolved = { entries: new Map(), months: new Map() }
  if (entry.n !== 1) {
    return state
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const or = (v: unknown) => (v === null || v === undefined ? null : String(v))
  for (const r of rows('timesheet.entry')) {
    const id = String(r.id)
    state.entries.set(id, {
      circle: String(r.circle),
      id,
      member: String(r.member),
      day: String(r.day),
      minutes: null,
      billable: r.billable === true,
      note: String(r.note ?? ''),
      committed: r.minutes === null || r.minutes === undefined ? [] : [committed(r.minutes, entry.n, id)],
    })
  }
  for (const r of rows('timesheet.period')) {
    const m: Month = {
      circle: String(r.circle),
      member: String(r.member),
      month: String(r.month),
      submitted: or(r.submitted),
      approved: or(r.approved),
      approver: or(r.approver),
    }
    state.months.set(key(m), m)
  }
  return state
}

// The members whose `payroll` data entry `entry` erased, each `$erasure`
// its payload keeps naming one as its subject, as `cella.fold_erasures`
// reads them.
export function erased(entry: Settled): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('payroll')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The entries and months a log's settled entries make, in order: from the
// rows its founding carried, each event upcast from the version its
// entry was written at to the latest and evolved on the state before
// it. An entry's erasures follow its event, as its folds are followed by
// them.
export function replay(entries: Iterable<Settled>): Evolved {
  let state: Evolved = { entries: new Map(), months: new Map() }
  for (const entry of entries) {
    const found = carried(entry)
    if (found.entries.size > 0 || found.months.size > 0) {
      state = { entries: new Map([...state.entries, ...found.entries]), months: new Map([...state.months, ...found.months]) }
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state = evolve(state, e)
    }
    for (const member of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, member })
    }
  }
  return state
}

// What a write of an entry's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the entry's month shown by `evolve`, the same evolve replay
// equality holds equal to the folds, the month's standing and the
// entry's read from its days as `timesheet.period`'s readers read them.
// Its hours, billable hours and entries stay the page's. Null for a write
// that makes no event of a month: a log, a body's save, and a
// correction, whose minutes are personal and which evolve holds only as
// their commitment, so its hours show once it settles; and null for what
// evolve refuses from the month shown, an approval of a month open or
// approved already and a submission of one approved, whose refusal the
// write's answer brings. The server's guard still decides whether the
// write may be made.
export function intended(action: string, s: Detail, by: { actor: string; day: string }): Detail | null {
  const sheet = s.sheet
  const e = event({ n: 0, op: `timesheet:period:${action}`, actor: by.actor, date: by.day, payload: { member: sheet.member, month: sheet.month, circle: sheet.circle }, v: versions })
  if (!e || (e.type !== 'submitted' && e.type !== 'approved')) {
    return null
  }
  const shown: Month = { circle: sheet.circle, member: sheet.member, month: sheet.month, submitted: sheet.submitted, approved: sheet.approved, approver: sheet.approver }
  let next: Month | undefined
  try {
    next = evolve({ entries: new Map(), months: new Map([[key(shown), shown]]) }, e).months.get(key(shown))
  } catch {
    return null
  }
  if (!next) {
    return null
  }
  const state: State = next.approved ? 'approved' : next.submitted ? 'submitted' : 'open'
  return { ...s, state, sheet: { ...sheet, submitted: next.submitted, approved: next.approved, approver: next.approver, state } }
}
