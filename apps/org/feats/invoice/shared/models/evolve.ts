import type { Upcasters, Versions } from '@cella/org-models'
import { whole } from '@cella/org-db'
import { upcast } from '@cella/org-models'
import type { Detail, Seller } from './invoice.ts'

// An invoice's state evolved from its domain events (architecture/record-changes.md,
// "Domain events over time"): an invoice issued as its entry keeps it,
// on the number its id names in its series, sent once and never once
// voided, and voided once, its personal values as the commitments the
// log keeps. Its lines, payments and series, rows of their own, its
// body, which a body's save folds apart, and its circle, the assembly's,
// its evolve leaves out. The folds stay the authority: its test holds a
// log folded by them and replayed by this evolve equal, invoice by
// invoice, as every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A personal value of the invoice as the log committed to it, by the
// entry that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// An invoice as evolve makes it from the log: as `invoice.invoice` holds
// it, but its body and its circle, each amount in its currency's minor
// units and each personal value as its commitment.
export interface Evolved {
  id: string
  series: string
  number: number
  issued: string
  due: string
  bill_to: Committed
  bill_address: Committed | null
  seller: Seller
  label: string
  currency: string
  net: number
  vat: number | null
  total: number
  sent: string | null
  voided: string | null
  reason: Committed | null
}

// Invoice's domain events, each an entry of one of its commands read as
// its folds read it: each day the one its payload names. An erasure of
// an invoice's `books` data takes its commitments, as its fold takes
// them (`cella.fold_erasures`).
export type Event =
  | ({ type: 'issued'; n: number; invoice: string } & Omit<Evolved, 'id' | 'number' | 'bill_to' | 'bill_address' | 'sent' | 'voided' | 'reason'> & {
      bill_to: unknown
      bill_address: unknown
    })
  | { type: 'sent'; n: number; invoice: string; day: string | null }
  | { type: 'voided'; n: number; invoice: string; day: string; reason: unknown }
  | { type: 'erased'; n: number; invoice: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { issued: 2, sent: 1, voided: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each. An issue at v2 may keep the seller's QST registration
// number beside its VAT number; at v1 it kept none, which v2 reads as a
// seller with no QST number, so the step leaves it as it is.
export const upcasters: Upcasters<Event> = Object.freeze({
  issued: [(e: Readonly<Record<string, unknown>>) => e],
})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`invoice: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => String(v)
const minor = (v: unknown) => whole(v, true)
const day = (v: unknown) => (v === null || v === undefined ? null : text(v))

const committed = (value: unknown, n: number, id: string, what: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as Partial<Commitment>).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`invoice: entry ${n} keeps the ${what} of ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

const required = (value: unknown, n: number, id: string, what: string): Committed => {
  const c = committed(value, n, id, what)
  if (!c) {
    throw new Error(`invoice: entry ${n} keeps no ${what} of ${id}`)
  }
  return c
}

// The number an invoice's id names in its series, as `invoice.number_id`
// writes it: the series, a dash and the number, four digits or more; NaN
// for an id that is not one.
export function numberOf(id: string, series: string): number {
  const digits = id.startsWith(`${series}-`) ? id.slice(series.length + 1) : ''
  const number = /^\d+$/.test(digits) ? Number(digits) : Number.NaN
  return number > 0 && digits === String(number).padStart(4, '0') ? number : Number.NaN
}

// The domain event an entry of the log is, or null for one that changes
// no invoice's row: a payment, a row of its own, or a body's save. An
// invoice is in the currency its entry names, `base`, the coop's, where
// it names none, as its fold reads it.
export function event(entry: Entry, base: string): Event | null {
  const p = entry.payload
  const invoice = text(p.invoice)
  switch (entry.op) {
    case 'invoice:invoice:issue':
      return {
        type: 'issued',
        n: entry.n,
        invoice,
        series: text(p.series),
        issued: text(p.issued),
        due: text(p.due),
        bill_to: p.bill_to,
        bill_address: p.bill_address,
        seller: p.seller as Seller,
        label: text(p.label),
        currency: typeof p.currency === 'string' ? p.currency : base,
        net: minor(p.net) ?? Number.NaN,
        vat: minor(p.vat),
        total: minor(p.total) ?? Number.NaN,
      }
    case 'invoice:invoice:send':
      return { type: 'sent', n: entry.n, invoice, day: day(p.sent) }
    case 'invoice:invoice:void':
      return { type: 'voided', n: entry.n, invoice, day: text(p.voided), reason: p.reason }
    default:
      return null
  }
}

// The invoice after an event, from the one before it: an issue from
// none, on the number its id names in its series, refused where its
// figures do not make its total, as its CHECK refuses it; a send of an
// invoice there, which keeps its first day and leaves a voided one
// unsent; a void of one there, refused once it is voided, as its trigger
// refuses it; an erasure taking its commitments.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'issued') {
    if (s) {
      throw new Error(`invoice: entry ${e.n} issues ${e.invoice}, which is already there`)
    }
    const number = numberOf(e.invoice, e.series)
    if (Number.isNaN(number)) {
      throw new Error(`invoice: entry ${e.n} issues ${e.invoice}, which is no number of ${e.series}`)
    }
    if (!Number.isSafeInteger(e.net) || !Number.isSafeInteger(e.total) || e.net + (e.vat ?? 0) !== e.total) {
      throw new Error(`invoice: entry ${e.n} issues ${e.invoice} for ${e.total} minor units of ${e.currency}, but its figures come to ${e.net + (e.vat ?? 0)}`)
    }
    const { type: _, n: __, invoice, bill_to, bill_address, ...issued } = e
    return {
      ...issued,
      id: invoice,
      number,
      bill_to: required(bill_to, e.n, invoice, 'name billed'),
      bill_address: committed(bill_address, e.n, invoice, 'address billed'),
      sent: null,
      voided: null,
      reason: null,
    }
  }
  if (!s) {
    throw new Error(`invoice: entry ${e.n} has ${e.invoice} ${e.type}, which no issue made`)
  }
  switch (e.type) {
    case 'sent':
      return s.sent || s.voided || !e.day ? s : { ...s, sent: e.day }
    case 'voided':
      if (s.voided) {
        throw new Error(`invoice: entry ${e.n} voids ${e.invoice}, which was voided on ${s.voided}`)
      }
      return { ...s, voided: e.day, reason: required(e.reason, e.n, e.invoice, 'reason') }
    case 'erased': {
      const taken = (c: Committed | null) => c && { ...c, commitment: null }
      return { ...s, bill_to: { ...s.bill_to, commitment: null }, bill_address: taken(s.bill_address), reason: taken(s.reason) }
    }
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
  try {
    return whole(v)
  } catch {
    throw new Error(`invoice: entry ${n} carries ${id} with an amount of ${JSON.stringify(v)}, not in minor units; until launch a log is rebuilt, never upgraded: rebuild the database with cella db reset`)
  }
}

// The invoices the log's founding, its first entry, carries, as evolve
// holds them, each as `invoice.invoice` held it but its body and circle,
// each personal value the commitment the founding keeps and its seller
// read from the jsonb's text it carries; none for any
// other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'invoice.invoice')?.rows ?? []).map((r) => {
    const id = text(r.id)
    return {
      id,
      series: text(r.series),
      number: Number(r.number),
      issued: text(r.issued),
      due: text(r.due),
      bill_to: required(r.bill_to, entry.n, id, 'name billed'),
      bill_address: committed(r.bill_address, entry.n, id, 'address billed'),
      seller: (typeof r.seller === 'string' ? JSON.parse(r.seller) : r.seller) as Seller,
      label: text(r.label),
      currency: text(r.currency),
      net: carriedMinor(r.net, entry.n, id) ?? Number.NaN,
      vat: carriedMinor(r.vat, entry.n, id),
      total: carriedMinor(r.total, entry.n, id) ?? Number.NaN,
      sent: day(r.sent),
      voided: day(r.voided),
      reason: committed(r.reason, entry.n, id, 'reason'),
    }
  })
}

// The invoices whose `books` data entry `entry` erased, each `$erasure`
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

// The invoices a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the invoice it names. An
// entry's erasures follow its event, as its folds are followed by them.
// `base` is the coop's base currency, `cella.base()`.
export function replay(entries: Iterable<Entry>, base: string): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry, base)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.invoice, evolve(state.get(e.invoice) ?? null, e))
    }
    for (const id of erased(entry)) {
      const s = state.get(id)
      if (s) {
        state.set(id, evolve(s, { type: 'erased', n: entry.n, invoice: id }))
      }
    }
  }
  return state
}

// What a write of an invoice's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the invoice shown by `evolve`, the same evolve replay
// equality holds equal to the folds: a send dates it sent on the day,
// keeping the first day of one already sent and leaving a voided one
// unsent; a void dates it voided on the day, and one voided already,
// which evolve refuses, predicts none. What evolve keeps in its own
// shape, the name and address billed and the reason as their commitments
// and the seller, stays the page's, as do its lines, payments and
// standing, which `invoice.standing` reads and the write's answer brings;
// a void's reason, which the log keeps only as its commitment, is shown
// as its form sends it, `by.fields.reason`. The page offers Mark sent,
// and invoice-transaction's form the void, its own command wrapped with
// its posting; an issue, a payment and a body's save are predicted by
// none and show their result once they settle. The server's guard still
// decides whether the write may be made, as a void once anything was
// paid.
const unread: Seller = { name: null, form: null, capital: null, siren: null, rcs: null, vat: null, seat: null }
const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

export function intended(action: string, s: Detail, by: { actor: string; day: string; fields?: Record<string, string | string[]> }): Detail | null {
  const reason = one(by.fields?.reason)
  const payload = action === 'send' ? { invoice: s.id, sent: by.day } : action === 'void' && reason ? { invoice: s.id, voided: by.day, reason: { $commit: '' } } : null
  if (!payload) {
    return null
  }
  const shown: Evolved = { ...s, bill_to: { commitment: null, n: 0 }, bill_address: null, reason: null, seller: unread }
  try {
    const e = event({ n: 0, op: `invoice:invoice:${action}`, actor: by.actor, date: by.day, payload, v: versions }, s.currency)!
    const { bill_to: _, bill_address: __, reason: ___, seller: ____, ...next } = evolve(shown, e)
    return { ...s, ...next, reason: action === 'void' ? reason : s.reason }
  } catch {
    return null
  }
}
