import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Payslip, State } from './payslip.ts'

// A pay run's state evolved from its domain events (architecture/getting-there.md,
// "Replay equality"): a run prepared by its generation with a payslip
// for each member its figures name, each figure as its commitment, then
// approved and paid, each on its entry's day, as its folds set them. A
// run declares no lifecycle to step, so evolve sets its days as its
// folds do and refuses what its triggers refuse: a second run of a
// month, an approval of a run approved already, a payment of one not
// approved or paid already. Its circle, the assembly's where a
// generation makes it, which its entries name for the guards alone, a
// payslip's body, which a body's save folds apart, and its minutes,
// whose commitment payslip-timesheet's fold applies and its evolve
// makes, its evolve leaves out; so too the terms and the
// salaries, which no action of the feat writes, the founding alone
// carrying them. The folds stay the authority: its test holds a log
// folded by them and replayed by this evolve equal, run by run, as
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

// A personal value as the log keeps it: its commitment, in hex.
export interface Commitment {
  $commit: string
}

// A personal value of a payslip as the log committed to it, by the entry
// that did; its commitment null where the entry kept none or an erasure
// took it.
export interface Committed {
  commitment: string | null
  n: number
}

// The figures a payslip commits to, as its fold names their fields.
export const figures = ['gross', 'employee', 'employer', 'net'] as const
export type Figure = (typeof figures)[number]

// A payslip as evolve makes it: its month and member, its currency and
// its figures as their commitments.
export type Slip = { month: string; member: string; currency: string } & Record<Figure, Committed>

// A run as evolve makes it from the log: as `payslip.run` holds it, but
// its circle, and its payslips, by member.
export interface Evolved {
  month: string
  generated: string
  approved: string | null
  approver: string | null
  paid: string | null
  payslips: Slip[]
}

// Payslip's domain events, each an entry of one of its commands read as
// its folds read it: the day is the entry's date, the approver its
// actor. An erasure of a member's `payroll` data takes the commitments
// of their payslips, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'generated'; n: number; month: string; day: string; payslips: Slip[] }
  | { type: 'approved'; n: number; month: string; day: string; approver: string }
  | { type: 'paid'; n: number; month: string; day: string }
  | { type: 'erased'; n: number; month: string; member: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { generated: 1, approved: 1, paid: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`payslip: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const committed = (value: unknown, n: number, field: string, member: string): Committed => {
  if (value === null || value === undefined) {
    return { commitment: null, n }
  }
  const hex = (value as Partial<Commitment>)?.$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`payslip: entry ${n} keeps the ${field} of ${member} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

const day = (v: unknown) => (v === null || v === undefined ? null : String(v))

// A payslip of `month` from what its entry or its founding row names: its
// currency, the coop's `base` where it names none.
const slip = (month: string, r: Record<string, unknown>, n: number, base: string): Slip => {
  const member = String(r.member)
  return {
    month,
    member,
    currency: typeof r.currency === 'string' ? r.currency : base,
    ...(Object.fromEntries(figures.map((f) => [f, committed(r[f], n, f, member)])) as Record<Figure, Committed>),
  }
}

// The domain event an entry of the log is, or null for one that changes
// no run's row: a body's save. `base` is the coop's currency.
export function event(entry: Entry, base: string): Event | null {
  const p = entry.payload
  const at = { n: entry.n, month: String(p.month), day: entry.date }
  switch (entry.op) {
    case 'payslip:run:generate':
      return {
        type: 'generated',
        ...at,
        payslips: ((p.figures as Record<string, unknown>[] | undefined) ?? []).map((f) => slip(at.month, f, entry.n, base)),
      }
    case 'payslip:run:approve':
      return { type: 'approved', ...at, approver: entry.actor }
    case 'payslip:run:pay':
      return { type: 'paid', ...at }
    default:
      return null
  }
}

// The run after an event, from the one before it: a generation from
// none, prepared on its day with its payslips; an approval of a run not
// approved, on its day by its actor; a payment of one approved and not
// paid, on its day; an erasure taking the commitments of the member's
// payslip.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'generated') {
    if (s) {
      throw new Error(`payslip: entry ${e.n} prepares ${e.month}'s run, which was prepared on ${s.generated}`)
    }
    return { month: e.month, generated: e.day, approved: null, approver: null, paid: null, payslips: e.payslips }
  }
  if (!s) {
    throw new Error(`payslip: entry ${e.n} has ${e.month}'s run ${e.type}, which no generation made`)
  }
  switch (e.type) {
    case 'approved':
      if (s.approved) {
        throw new Error(`payslip: entry ${e.n} approves ${e.month}'s run, which was approved on ${s.approved}`)
      }
      return { ...s, approved: e.day, approver: e.approver }
    case 'paid':
      if (s.paid) {
        throw new Error(`payslip: entry ${e.n} pays ${e.month}'s run, which was paid on ${s.paid}`)
      }
      if (!s.approved) {
        throw new Error(`payslip: entry ${e.n} pays ${e.month}'s run, which is not approved`)
      }
      return { ...s, paid: e.day }
    case 'erased':
      return {
        ...s,
        payslips: s.payslips.map((p) =>
          p.member === e.member ? { ...p, ...(Object.fromEntries(figures.map((f) => [f, { ...p[f], commitment: null }])) as Record<Figure, Committed>) } : p,
        ),
      }
  }
}

type Carried = { tables?: { table: string; rows: Record<string, unknown>[] }[] }

// The runs the log's founding, its first entry, carries, as evolve holds
// them, each as `payslip.run` held it but its circle, with the payslips
// `payslip.payslip` held of it, each figure the commitment the founding
// keeps; none for any other entry.
export function carried(entry: Entry, base: string): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as Carried | undefined)?.tables ?? []
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const runs = new Map<string, Evolved>(
    rows('payslip.run').map((r) => [
      String(r.month),
      { month: String(r.month), generated: String(r.generated), approved: day(r.approved), approver: day(r.approver), paid: day(r.paid), payslips: [] },
    ]),
  )
  for (const r of rows('payslip.payslip')) {
    const run = runs.get(String(r.month))
    if (!run) {
      throw new Error(`payslip: entry ${entry.n} carries a payslip of ${String(r.month)}, whose run it does not carry`)
    }
    run.payslips.push(slip(run.month, r, entry.n, base))
  }
  return [...runs.values()]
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

// The runs a log's settled entries make, by month, in order: from the
// runs and payslips its founding carried, each event upcast from the
// version its entry was written at to the latest and evolved on the
// run it names. An entry's erasures follow its event, as its folds are
// followed by them. `base` is the coop's currency.
export function replay(entries: Iterable<Entry>, base: string): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const run of carried(entry, base)) {
      state.set(run.month, run)
    }
    const was = event(entry, base)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.month, evolve(state.get(e.month) ?? null, e))
    }
    for (const member of erased(entry)) {
      for (const [month, s] of state) {
        if (s.payslips.some((p) => p.member === member)) {
          state.set(month, evolve(s, { type: 'erased', n: entry.n, month, member }))
        }
      }
    }
  }
  return state
}

// What a write of a payslip's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log for the payslip's month, by `actor` on `day`, read as
// `event` reads it and applied to its run by `evolve`, the same evolve
// replay equality holds equal to the folds: an approval dates the run
// approved on the day by its actor, a payment dates it paid; where its
// run stands reads its days as the payslip's read does, paid once paid,
// approved once approved. Its figures, hours and member stay the page's,
// as do the run's other payslips, which the page does not show. Null for
// a body's save, which makes no event of a run, and for a write evolve
// refuses from the run shown, an approval of one approved or a payment of
// one not approved or paid, whose refusal the write's answer brings. The
// server's guard still decides whether the write may be made.
const stands = (r: Pick<Evolved, 'approved' | 'paid'>): State => (r.paid ? 'paid' : r.approved ? 'approved' : 'prepared')

export function intended(action: string, s: Payslip, by: { actor: string; day: string }): Payslip | null {
  const e = event({ n: 0, op: `payslip:run:${action}`, actor: by.actor, date: by.day, payload: { month: s.month }, v: versions }, s.currency)
  if (!e || e.type === 'generated') {
    return null
  }
  const run: Evolved = { month: s.month, generated: s.generated, approved: s.approved, approver: s.approver, paid: s.paid, payslips: [] }
  let next: Evolved
  try {
    next = evolve(run, e)
  } catch {
    return null
  }
  const { approved, approver, paid } = next
  return { ...s, approved, approver, paid, state: stands(next) }
}
