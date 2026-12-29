import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { contracts, type Contract } from './worker.ts'

// A worker's state evolved from their domain events (architecture/record-changes.md,
// "Domain events over time"): a worker hired under the address their
// entry names, with the job, contract, days and minutes it keeps, hired
// on the entry's day, their name as the commitment the log keeps. Their
// circle, the assembly's, which no entry names, its evolve leaves out.
// The folds stay the authority: its test holds a log folded by them and
// replayed by this evolve equal, worker by worker, as every e2e scenario
// folded holds its log (`_e2e/fold.ts`).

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

// The register's copy of a worker's name as the log committed to it, by
// the entry that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// A worker as evolve makes them from the log: as `employment.worker`
// holds them, but their circle, their name as the commitment its column
// holds.
export interface Evolved {
  address: string
  name: Committed | null
  job: string
  contract: Contract
  start: string
  until: string | null
  minutes: number
  hired: string
  // The circle membership of their working circle the hire made, core's
  // seat by its id, null where it made none.
  membership: number | null
}

// Employment's domain events, an entry of each of its commands read as
// its fold reads it: a hire, of the worker, job, contract, days and
// minutes its entry names, on its day, with the circle membership it
// made; and a leaving, the last day its entry names. An erasure of a worker's `payroll` data
// takes their name's commitment, as its fold takes it
// (`cella.fold_erasures`).
export type Event =
  | {
      type: 'hired'
      n: number
      worker: string
      name: unknown
      job: string
      contract: string
      start: string
      until: string | null
      minutes: number
      date: string
      membership: number | null
    }
  | { type: 'left'; n: number; worker: string; until: string }
  | { type: 'erased'; n: number; worker: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { hired: 2, left: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each: a hire at v1 made no circle membership, which v2 carries.
export const upcasters: Upcasters<Event> = Object.freeze({
  hired: [(e: Readonly<Record<string, unknown>>) => ({ ...e, membership: e.membership ?? null })],
})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`employment: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

const committed = (value: unknown, n: number, address: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as { $commit?: unknown }).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`employment: entry ${n} keeps the name of ${address} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// The seat of the circle membership a hire carries under `members`, by
// core circle's keys, as its fold keeps it; null where it carries none.
const seatOf = (members: unknown): number | null => {
  const joined = (members as { joined?: { seat?: unknown }[] } | undefined)?.joined ?? []
  return joined.length > 0 && joined[0].seat != null ? Number(joined[0].seat) : null
}

// The domain event an entry of the log is, or null for one that changes
// no worker's row: another feat's.
export function event(entry: Entry): Event | null {
  const p = entry.payload
  if (entry.op === 'employment:worker:end') {
    return { type: 'left', n: entry.n, worker: String(p.worker), until: String(p.until) }
  }
  if (entry.op !== 'employment:worker:hire') {
    return null
  }
  return {
    type: 'hired',
    n: entry.n,
    worker: String(p.worker),
    name: p.name,
    job: String(p.job ?? ''),
    contract: String(p.contract),
    start: String(p.start),
    until: text(p.until),
    minutes: Number(p.minutes),
    date: entry.date,
    membership: seatOf(p.members),
  }
}

// What `employment.worker`'s checks hold of a worker: a job named, a
// contract it knows, one not running backward, a fixed-term one or an
// apprenticeship naming its last day, and the minutes of a week, more
// than none and at most 48 hours. Each says how a fold refuses an entry
// breaking it and how a hire refuses a write that would.
const holds: { broken: (s: Evolved) => boolean; folded: (s: Evolved, n: number) => string; refused: (s: Evolved) => string }[] = [
  {
    broken: (s) => s.job === '',
    folded: (s, n) => `employment: entry ${n} hires ${s.address} to no job`,
    refused: () => 'the worker is hired to no job: name the job they are hired to',
  },
  {
    broken: (s) => !(contracts as readonly string[]).includes(s.contract),
    folded: (s, n) => `employment: entry ${n} hires ${s.address} on a contract, ${s.contract}, which no worker holds`,
    refused: (s) => `“${s.contract}” is no contract: ${contracts.join(', ')}`,
  },
  {
    broken: (s) => s.until !== null && s.until < s.start,
    folded: (s, n) => `employment: entry ${n} hires ${s.address} on a contract ending ${s.until}, before it starts on ${s.start}`,
    refused: (s) => `the contract ends on ${s.until}, before it starts on ${s.start}: end it on its first day or later`,
  },
  {
    broken: (s) => s.contract !== 'permanent' && s.until === null,
    folded: (s, n) => `employment: entry ${n} hires ${s.address} on a contract, ${s.contract}, naming no last day`,
    refused: (s) => `the contract, ${s.contract}, names no last day: name the day it ends`,
  },
  {
    broken: (s) => !Number.isInteger(s.minutes) || s.minutes <= 0 || s.minutes > 48 * 60,
    folded: (s, n) => `employment: entry ${n} hires ${s.address} for ${s.minutes} minutes a week, not more than none and at most 48 hours`,
    refused: (s) => `the worker is hired for ${s.minutes} minutes a week: hire them for more than none and at most 48 hours`,
  },
]

// Why a write leaving a worker so would be refused, or null where they
// hold: what the hire refuses before it writes.
export function breaks(s: Evolved): string | null {
  return holds.find((h) => h.broken(s))?.refused(s) ?? null
}

// The worker after an event, from the one before: a hire from none, as
// its entry names them, hired on its day, with the circle membership it
// made; a leaving, of a worker there, their last day the one it names; an
// erasure, of a worker there,
// taking their name's commitment, the column still `redacted`. A hire
// leaving the worker breaking what `employment.worker` holds is refused,
// as the fold refuses it.
export function evolve(s: Evolved | null, e: Event): Evolved {
  const next = step(s, e)
  const broken = e.type === 'hired' || e.type === 'left' ? holds.find((h) => h.broken(next)) : undefined
  if (broken) {
    throw new Error(broken.folded(next, e.n))
  }
  return next
}

// The worker after an event, as `evolve` makes them but unjudged by what
// `employment.worker` holds, which the hire judges (`breaks`) before it
// writes.
export function step(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'hired') {
    if (s) {
      throw new Error(`employment: entry ${e.n} hires ${e.worker}, who is already a worker`)
    }
    return {
      address: e.worker,
      name: committed(e.name, e.n, e.worker),
      job: e.job,
      contract: e.contract as Contract,
      start: e.start,
      until: e.until,
      minutes: e.minutes,
      hired: e.date,
      membership: e.membership,
    }
  }
  if (e.type === 'left') {
    if (!s) {
      throw new Error(`employment: entry ${e.n} ends the contract of ${e.worker}, who is not a worker`)
    }
    return { ...s, until: e.until }
  }
  if (!s) {
    throw new Error(`employment: entry ${e.n} has ${e.worker} erased, who is not a worker`)
  }
  return { ...s, name: s.name && { ...s.name, commitment: null } }
}

// The workers the log's founding, its first entry, carries, as evolve
// holds them, each as `employment.worker` held them but their circle,
// their name the commitment the founding keeps; none for any other
// entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'employment.worker')?.rows ?? []).map((r) => {
    const address = String(r.address)
    return {
      address,
      name: committed(r.name, entry.n, address),
      job: String(r.job),
      contract: String(r.contract) as Contract,
      start: String(r.start),
      until: text(r.until),
      minutes: Number(r.minutes),
      hired: String(r.hired),
      membership: r.membership == null ? null : Number(r.membership),
    }
  })
}

// The workers whose `payroll` data entry `entry` erased, each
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

// The workers a log's settled entries make, by address, in order: from
// the rows its founding carried, each hire upcast from the version its
// entry was written at to the latest and evolved. An entry's erasures
// follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.address, row)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.worker, evolve(state.get(e.worker) ?? null, e))
    }
    for (const address of erased(entry)) {
      const s = state.get(address)
      if (s) {
        state.set(address, evolve(s, { type: 'erased', n: entry.n, worker: address }))
      }
    }
  }
  return state
}
