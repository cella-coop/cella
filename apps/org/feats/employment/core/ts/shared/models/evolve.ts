import { contracts, type Contract } from './worker.ts'

// A worker's state evolved from their domain events (architecture.md,
// "Domain events over time"): a worker hired under the address their
// entry names, with the job, contract, days and minutes it keeps, hired
// on the entry's day, their name as the commitment the log keeps. Their
// circle, the assembly's, which no entry names, its evolve leaves out.
// The folds stay the authority: its test holds a log folded by them and
// replayed by this evolve equal, worker by worker, as every e2e scenario
// folded holds its log (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it.
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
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
}

// Employment's domain event, an entry of its one command read as its
// fold reads it: a hire, of the worker, job, contract, days and minutes
// its entry names, on its day. An erasure of a worker's `payroll` data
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
    }
  | { type: 'erased'; n: number; worker: string }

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

// The domain event an entry of the log is, or null for one that changes
// no worker's row: another feat's.
export function event(entry: Entry): Event | null {
  if (entry.op !== 'employment:worker:hire') {
    return null
  }
  const p = entry.payload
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
  }
}

// A worker as `employment.worker`'s checks hold them: a job named, a
// contract it knows, one not running backward, a fixed-term one or an
// apprenticeship naming its last day, and the minutes of a week, more
// than none and at most 48 hours; refused otherwise, as they refuse it.
function held(s: Evolved, n: number): Evolved {
  if (s.job === '') {
    throw new Error(`employment: entry ${n} hires ${s.address} to no job`)
  }
  if (!(contracts as readonly string[]).includes(s.contract)) {
    throw new Error(`employment: entry ${n} hires ${s.address} on a contract, ${s.contract}, which no worker holds`)
  }
  if (s.until !== null && s.until < s.start) {
    throw new Error(`employment: entry ${n} hires ${s.address} on a contract ending ${s.until}, before it starts on ${s.start}`)
  }
  if (s.contract !== 'permanent' && s.until === null) {
    throw new Error(`employment: entry ${n} hires ${s.address} on a contract, ${s.contract}, naming no last day`)
  }
  if (!Number.isInteger(s.minutes) || s.minutes <= 0 || s.minutes > 48 * 60) {
    throw new Error(`employment: entry ${n} hires ${s.address} for ${s.minutes} minutes a week, not more than none and at most 48 hours`)
  }
  return s
}

// The worker after an event, from the one before: a hire from none, as
// its entry names them, hired on its day; an erasure, of a worker there,
// taking their name's commitment, the column still `redacted`.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'hired') {
    if (s) {
      throw new Error(`employment: entry ${e.n} hires ${e.worker}, who is already a worker`)
    }
    return held(
      {
        address: e.worker,
        name: committed(e.name, e.n, e.worker),
        job: e.job,
        contract: e.contract as Contract,
        start: e.start,
        until: e.until,
        minutes: e.minutes,
        hired: e.date,
      },
      e.n,
    )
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
// the rows its founding carried, each hire evolved. An entry's erasures
// follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.address, row)
    }
    const e = event(entry)
    if (e) {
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
