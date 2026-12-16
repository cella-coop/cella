import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Invoice-transaction's state evolved from its own domain events
// (architecture.md, "One command"): which entry each invoice's event
// posted, its issue, each payment and its void, read by
// invoice-transaction's own payload keys, `entry`, `invoice` and
// `payment`, from the invoice feat's issue, payment and void. The invoice
// is the invoice feat's evolve's to move and the entry the transaction
// feat's to post, from the same entry's `posting`; this evolve makes only
// the link. A payment that merged posted nothing, and links nothing. A
// link's circle, which no entry names, it leaves out. The folds stay the
// authority: its test holds a log folded by them and replayed by this
// evolve equal, row for row, as every e2e scenario folded holds its log
// (`_e2e/fold.ts`).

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

// The event of an invoice an entry posted, as
// `invoice_transaction.posting` names it.
export type Posts = 'issue' | 'payment' | 'void'

// A posting as evolve holds it: the entry, the invoice, its event and,
// for a payment, the invoice feat's payment.
export interface Link {
  entry: string
  invoice: string
  event: Posts
  payment: number | null
}

// Invoice-transaction's domain events: an invoice issued to the books, a
// payment of it received at the bank, and its void credited back, each
// by the entry it posted.
export type Event =
  | { type: 'billed' | 'credited'; n: number; entry: string; invoice: string }
  | { type: 'received'; n: number; entry: string; invoice: string; payment: number }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { billed: 1, received: 1, credited: 1 } as const satisfies Versions<Event>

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
    throw new Error(`invoice-transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const ops: Readonly<Record<string, { type: Event['type']; posts: Posts }>> = {
  'invoice:invoice:issue': { type: 'billed', posts: 'issue' },
  'invoice:invoice:payment': { type: 'received', posts: 'payment' },
  'invoice:invoice:void': { type: 'credited', posts: 'void' },
}

const posts = (type: Event['type']): Posts => (type === 'billed' ? 'issue' : type === 'received' ? 'payment' : 'void')

// The domain event an entry of the log is, or null for another slice's
// and for a payment that merged, which posted no entry; refused, as its
// fold refuses it, where an entry posted keeps no posting, so no fold
// rebuilds it.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  const is = ops[op]
  if (!is || p.entry === null || p.entry === undefined) {
    return null
  }
  if (p.posting === null || p.posting === undefined) {
    throw new Error(`invoice-transaction: entry ${n} keeps no posting of ${p.invoice}'s ${is.posts}, so no fold rebuilds it`)
  }
  const base = { n, entry: String(p.entry), invoice: String(p.invoice) }
  return is.type === 'received' ? { type: 'received', ...base, payment: Number(p.payment) } : { type: is.type, ...base }
}

// The state after an event, from the one before it, as its fold writes
// it; a fresh state, the one before it unchanged. An entry posts one
// event, an invoice is issued and voided once each, and a payment posts
// one entry, as the table's keys hold them.
export function evolve(before: Map<string, Link>, e: Event): Map<string, Link> {
  const s = new Map(before)
  const event = posts(e.type)
  const payment = e.type === 'received' ? e.payment : null
  if (s.has(e.entry)) {
    throw new Error(`invoice-transaction: entry ${e.n} links ${e.entry}, which is linked already`)
  }
  for (const l of s.values()) {
    if (payment === null ? l.invoice === e.invoice && l.event === event : l.payment === payment) {
      throw new Error(`invoice-transaction: entry ${e.n} links ${e.invoice}'s ${event}${payment === null ? '' : ` ${payment}`} to ${e.entry}, and ${l.entry} posted it already`)
    }
  }
  s.set(e.entry, { entry: e.entry, invoice: e.invoice, event, payment })
  return s
}

// The postings the log's founding, its first entry, carries, by entry;
// none for any other entry.
export function carried(entry: Entry): Map<string, Link> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'invoice_transaction.posting')?.rows ?? []
  return new Map(rows.map((r) => [String(r.entry), {
    entry: String(r.entry),
    invoice: String(r.invoice),
    event: r.event as Posts,
    payment: r.payment === null || r.payment === undefined ? null : Number(r.payment),
  }]))
}

// The postings a log's settled entries link, in order: from those its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Link> {
  let state = new Map<string, Link>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
