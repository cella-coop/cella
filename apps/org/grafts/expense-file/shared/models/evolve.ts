import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Expense-file's state evolved from its own domain events (architecture.md,
// "One command"): the receipts linked to expenses, each a file attached to
// the expense its entry names, by a claim carrying its receipt or a
// receipt attached later, read by expense-file's own payload keys,
// `expense` and `file`. The expense is the expense feat's evolve's to
// make and the file the file feat's, from the same entry; this evolve
// makes only the link. A link's circle, which no entry names, it leaves
// out. The folds stay the authority: its test holds a log folded by them
// and replayed by this evolve equal, row for row, as every e2e scenario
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

// A receipt as evolve holds it: the expense and the file it links.
export interface Linked {
  expense: string
  file: string
}

// Expense-file's domain event: a receipt linked to an expense, by a claim
// carrying it or by an attach.
export type Event = { type: 'receipted'; n: number; expense: string; file: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { receipted: 1 } as const satisfies Versions<Event>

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
    throw new Error(`expense-file: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for one that links no
// receipt: another slice's, or a claim carrying none, as its fold reads
// it (`expense_file.fold_capture`).
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op === 'expense-file:expense:attach' || (op === 'expense:expense:capture' && p.file !== null && p.file !== undefined)) {
    return { type: 'receipted', n, expense: String(p.expense), file: String(p.file) }
  }
  return null
}

// The state after an event, from the one before it, as its fold writes
// it; a fresh state, the one before it unchanged. A file is attached
// once, as the table's key holds it.
export function evolve(before: Map<string, Linked>, e: Event): Map<string, Linked> {
  const s = new Map(before)
  if (s.has(e.file)) {
    throw new Error(`expense-file: entry ${e.n} attaches ${e.file} to ${e.expense}, and it is attached already`)
  }
  s.set(e.file, { expense: e.expense, file: e.file })
  return s
}

// The links the log's founding, its first entry, carries, by file; none
// for any other entry.
export function carried(entry: Entry): Map<string, Linked> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'expense_file.receipt')?.rows ?? []
  return new Map(rows.map((r) => [String(r.file), { expense: String(r.expense), file: String(r.file) }]))
}

// The receipts a log's settled entries link, in order: from the links its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Linked> {
  let state = new Map<string, Linked>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
