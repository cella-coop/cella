import type { Move, Moves, Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Detail, Status } from './bill.ts'
import { status } from './status.ts'

// Bill's state evolved from its domain events (architecture.md,
// "Lifecycles"): a bill recorded in its lifecycle's first status, and
// approved and paid by its lifecycle's step, the evolve the lifecycle
// generates, which refuses a move from a status not its; bill's evolve
// keeps the rest of what an event changes, who approved it. The folds
// stay the authority: its test holds a log folded by them and replayed
// by this evolve equal, bill by bill, as every e2e scenario folded holds
// its log (`_e2e/fold.ts`).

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

// A bill as evolve makes it from the log: as `bill.bill` holds it, each
// amount in its currency's minor units.
export interface Evolved {
  circle: string
  id: string
  supplier: string
  reference: string
  issued: string
  due: string
  label: string
  category: string
  currency: string
  net: number
  vat: number | null
  total: number
  status: Status
  recorded: string
  recorder: string
  approved: string | null
  approver: string | null
  paid: string | null
}

// Bill's domain events, each an entry of one of its commands read as its
// folds read it: the day is the entry's date and who acted its actor.
export type Event =
  | ({ type: 'recorded'; n: number; bill: string } & Omit<Evolved, 'id' | 'status' | 'approved' | 'approver' | 'paid'>)
  | { type: 'approved'; n: number; bill: string; day: string; approver: string }
  | { type: 'paid'; n: number; bill: string; day: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { recorded: 1, approved: 1, paid: 1 } as const satisfies Versions<Event>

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
    throw new Error(`bill: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => String(v)
const minor = (v: unknown) => (v === null || v === undefined ? null : Number(v))

// The domain event an entry of the log is, or null for one that changes
// no bill: a record merged into a bill recorded before, or a body's save.
// A bill is in the currency its entry names, `base`, the coop's, where it
// names none, as its fold reads it.
export function event(entry: Entry, base: string): Event | null {
  const p = entry.payload
  const bill = text(p.bill)
  switch (entry.op) {
    case 'bill:bill:record':
      if (p.merged === true) {
        return null
      }
      return {
        type: 'recorded',
        n: entry.n,
        bill,
        circle: text(p.circle),
        supplier: text(p.supplier),
        reference: text(p.reference),
        issued: text(p.issued),
        due: text(p.due),
        label: text(p.label),
        category: text(p.category),
        currency: typeof p.currency === 'string' ? p.currency : base,
        net: minor(p.net) ?? Number.NaN,
        vat: minor(p.vat),
        total: minor(p.total) ?? Number.NaN,
        recorded: entry.date,
        recorder: entry.actor,
      }
    case 'bill:bill:approve':
      return { type: 'approved', n: entry.n, bill, day: entry.date, approver: entry.actor }
    case 'bill:bill:pay':
      return { type: 'paid', n: entry.n, bill, day: entry.date }
    default:
      return null
  }
}

// The bill after an event, from the one before it: a record from none,
// in its lifecycle's first status, refused where its figures do not make
// its total, as its CHECK refuses it; an approval or a payment of a bill
// that is there, by its lifecycle's step.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'recorded') {
    if (s) {
      throw new Error(`bill: entry ${e.n} records ${e.bill}, which is already there`)
    }
    if (!Number.isSafeInteger(e.net) || !Number.isSafeInteger(e.total) || e.net + (e.vat ?? 0) !== e.total) {
      throw new Error(`bill: entry ${e.n} records ${e.bill} for ${e.total} minor units of ${e.currency}, but its figures come to ${e.net + (e.vat ?? 0)}`)
    }
    const { type: _, n: __, bill, ...recorded } = e
    return { ...recorded, id: bill, status: status.states[0].value, approved: null, approver: null, paid: null }
  }
  if (!s) {
    throw new Error(`bill: entry ${e.n} has ${e.bill} ${e.type}, which no record made`)
  }
  switch (e.type) {
    case 'approved':
      return { ...status.step(s, 'bill:bill:approve', e.day), approver: e.approver }
    case 'paid':
      return status.step(s, 'bill:bill:pay', e.day)
  }
}

// An amount a founding carries, `cella.amount`'s text, its whole minor
// units, refused past what a number holds exactly or as an earlier shape
// where it is not minor units, as `40.00`: until launch a log is rebuilt,
// never upgraded, as `cella.fold_carried` refuses it.
const carriedMinor = (v: unknown, n: number, id: string): number | null => {
  if (v === null || v === undefined) {
    return null
  }
  const m = /^-?\d+$/.test(String(v)) ? Number(v) : Number.NaN
  if (!Number.isSafeInteger(m)) {
    throw new Error(`bill: entry ${n} carries ${id} with an amount of ${JSON.stringify(v)}, not in minor units; until launch a log is rebuilt, never upgraded: rebuild the database with cella db reset`)
  }
  return m
}

// The bills the log's founding, its first entry, carries, as evolve
// holds them, each as `bill.bill` held it but its body; none for any
// other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'bill.bill')?.rows ?? []).map((r) => {
    const id = text(r.id)
    const day = (v: unknown) => (v === null || v === undefined ? null : text(v))
    return {
      circle: text(r.circle),
      id,
      supplier: text(r.supplier),
      reference: text(r.reference),
      issued: text(r.issued),
      due: text(r.due),
      label: text(r.label),
      category: text(r.category),
      currency: text(r.currency),
      net: carriedMinor(r.net, entry.n, id) ?? Number.NaN,
      vat: carriedMinor(r.vat, entry.n, id),
      total: carriedMinor(r.total, entry.n, id) ?? Number.NaN,
      status: r.status as Status,
      recorded: text(r.recorded),
      recorder: text(r.recorder),
      approved: day(r.approved),
      approver: day(r.approver),
      paid: day(r.paid),
    }
  })
}

// The bills a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the bill it names. `base` is
// the coop's base currency, `cella.base()`; `chain` the versions and
// upcasters, bill's own but where a test gives others.
export function replay(
  entries: Iterable<Entry>,
  base: string,
  chain: { versions: Versions<Event>; upcasters: Upcasters<Event> } = { versions, upcasters },
): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry, base)
    if (was) {
      const e = upcast<Event>(chain.versions, chain.upcasters, was, written(entry, was.type))
      state.set(e.bill, evolve(state.get(e.bill) ?? null, e))
    }
  }
  return state
}

// What a write of a bill's page would leave it, as the page shows at once
// while the write is under way (immediate intent): the entry its command
// would log, by `actor` on `day`, read as `event` reads it and applied to
// the bill shown by `evolve`, the same evolve replay equality holds equal
// to the folds; its standing the one read, overdue until it is paid,
// as the day the page read may have passed since. Its lines and VAT stay the
// page's. Null for a write that makes no event of a bill it already
// holds, a record or a body's save, and for a move its lifecycle does not
// make from the status shown, whose refusal the write's answer brings.
// The server's guard still decides whether the write may be made.
export function intended(action: string, s: Detail, by: { actor: string; day: string }): Detail | null {
  const e = event({ n: 0, op: `bill:bill:${action}`, actor: by.actor, date: by.day, payload: { bill: s.id }, v: versions }, s.currency)
  const move: Move | undefined = (status.moves as Moves)[`bill:bill:${action}`]
  if (!e || e.type === 'recorded' || (move && !move.from.includes(s.status))) {
    return null
  }
  const { circle: _, ...next } = evolve({ ...s, circle: '' }, e)
  return { ...s, ...next, standing: next.status === 'paid' || s.standing !== 'overdue' ? next.status : 'overdue' }
}
