import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Expense-transaction's state evolved from its own domain events
// (architecture.md, "One command"): which entry each expense's event
// posted, its approval's charge and its reimbursement's payment, read by
// expense-transaction's own payload keys, `entry` and `expense`, from the
// expense feat's approval and reimbursement. The expense is the expense
// feat's evolve's to move and the entry the transaction feat's to post,
// from the same entry's `posting`; this evolve makes only the link. A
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

// The event of an expense an entry posted, as `expense_transaction.posting`
// names it.
export type Posts = 'charge' | 'payment'

// A posting as evolve holds it: the entry, the expense and its event.
export interface Link {
  entry: string
  expense: string
  event: Posts
}

// Expense-transaction's domain events: an expense's approval charged to
// the books, and its reimbursement paid from the bank, each by the entry
// it posted.
export type Event = { type: 'charged' | 'paid'; n: number; entry: string; expense: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { charged: 1, paid: 1 } as const satisfies Versions<Event>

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
    throw new Error(`expense-transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const ops: Readonly<Record<string, { type: Event['type']; posts: Posts }>> = {
  'expense:expense:approve': { type: 'charged', posts: 'charge' },
  'expense:expense:reimburse': { type: 'paid', posts: 'payment' },
}

const posts = (type: Event['type']): Posts => (type === 'charged' ? 'charge' : 'payment')

// The domain event an entry of the log is, or null for another slice's;
// refused, as its fold refuses it, where an approval or a reimbursement
// keeps no posting, so no fold rebuilds its entry.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  const is = ops[op]
  if (!is) {
    return null
  }
  if (p.posting === null || p.posting === undefined) {
    throw new Error(`expense-transaction: entry ${n} keeps no posting of ${p.expense}'s ${is.posts}, so no fold rebuilds it`)
  }
  return { type: is.type, n, entry: String(p.entry), expense: String(p.expense) }
}

// The state after an event, from the one before it, as its fold writes
// it; a fresh state, the one before it unchanged. An entry posts one
// event, and an expense's event posts one entry, as the table's keys
// hold them.
export function evolve(before: Map<string, Link>, e: Event): Map<string, Link> {
  const s = new Map(before)
  const event = posts(e.type)
  if (s.has(e.entry)) {
    throw new Error(`expense-transaction: entry ${e.n} links ${e.entry}, which is linked already`)
  }
  for (const l of s.values()) {
    if (l.expense === e.expense && l.event === event) {
      throw new Error(`expense-transaction: entry ${e.n} links ${e.expense}'s ${event} to ${e.entry}, and ${l.entry} posted it already`)
    }
  }
  s.set(e.entry, { entry: e.entry, expense: e.expense, event })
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
  const rows = tables.find((t) => t.table === 'expense_transaction.posting')?.rows ?? []
  return new Map(rows.map((r) => [String(r.entry), { entry: String(r.entry), expense: String(r.expense), event: r.event as Posts }]))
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
