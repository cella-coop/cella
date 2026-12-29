import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Payslip-timesheet's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): the minutes each payslip was worked,
// as the commitment the entry that timed it keeps, by its month and
// member, read by payslip-timesheet's own payload key, `timed`, from the
// part of the payslip feat's run its fold reads. The run and its payslips
// are the payslip feat's evolve's to make, from the same preparation;
// this evolve makes only their minutes, which it holds no table of: the
// fold applies their commitments to `payslip.payslip.minutes`, and an
// erasure of a member's `payroll` data takes them, as payslip's figures'.
// The fold stays the authority: its test holds a log folded by it and
// replayed by this evolve equal, commitment for commitment, as every e2e
// scenario folded holds its log (`_e2e/fold.ts`).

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

// A payslip's minutes as evolve holds them: its month and member, and
// the commitment the entry `n` kept of them, null where an erasure took
// it.
export interface Timed {
  month: string
  member: string
  minutes: { commitment: string | null; n: number }
}

// Payslip-timesheet's domain events: a run's payslips timed by the
// minutes of their members' approved months, each as its commitment; and
// an erasure of a member's `payroll` data, taking the commitments of
// their minutes, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'timed'; n: number; month: string; payslips: { member: string; minutes: string | null }[] }
  | { type: 'erased'; n: number; member: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { timed: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`payslip-timesheet: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// A personal value's commitment, null where the entry kept none; refused
// where it kept the value itself.
const committed = (value: unknown, n: number, member: string): string | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as Partial<Commitment>)?.$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`payslip-timesheet: entry ${n} keeps the minutes of ${member} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return hex
}

const key = (month: string, member: string) => `${month}~${member}`

// The domain event an entry of the log is, or null for another slice's,
// as its fold reads it (`payslip_timesheet.fold_generate`).
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'payslip:run:generate') {
    return null
  }
  const timed = (p.timed as { member: string; minutes: unknown }[] | undefined) ?? []
  return { type: 'timed', n, month: String(p.month), payslips: timed.map((t) => ({ member: String(t.member), minutes: committed(t.minutes, n, String(t.member)) })) }
}

// The state after an event, from the one before it, as its fold writes
// it: each payslip of the run timed by the commitment its entry keeps,
// one it kept none of left untimed; an erasure taking the commitments of
// the member's minutes. A fresh state, the one before it unchanged.
export function evolve(before: Map<string, Timed>, e: Event): Map<string, Timed> {
  const s = new Map(before)
  if (e.type === 'timed') {
    for (const p of e.payslips) {
      if (p.minutes !== null) {
        s.set(key(e.month, p.member), { month: e.month, member: p.member, minutes: { commitment: p.minutes, n: e.n } })
      }
    }
    return s
  }
  for (const [k, t] of s) {
    if (t.member === e.member) {
      s.set(k, { ...t, minutes: { ...t.minutes, commitment: null } })
    }
  }
  return s
}

// The minutes the log's founding, its first entry, carries, each a
// payslip's as `payslip.payslip` held it, as its commitment; none for any
// other entry.
export function carried(entry: Entry): Map<string, Timed> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'payslip.payslip')?.rows ?? []
  const s = new Map<string, Timed>()
  for (const r of rows) {
    const member = String(r.member)
    const commitment = committed(r.minutes, entry.n, member)
    if (commitment !== null) {
      s.set(key(String(r.month), member), { month: String(r.month), member, minutes: { commitment, n: entry.n } })
    }
  }
  return s
}

// The members whose `payroll` data entry `entry` erased, each `$erasure`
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

// The minutes a log's settled entries time, in order: from those its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it. An entry's
// erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>): Map<string, Timed> {
  let state = new Map<string, Timed>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
    for (const member of erased(entry)) {
      state = evolve(state, upcast<Event>(versions, upcasters, { type: 'erased', n: entry.n, member }, versions.erased))
    }
  }
  return state
}
