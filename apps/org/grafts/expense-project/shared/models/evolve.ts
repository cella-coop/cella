import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Filed, Rebill } from './rebill.ts'

// Expense-project's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): the project each expense is filed
// under, by the expense its entry names, read by expense-project's own
// payload keys, `expense` and `project`, the last filing of an expense
// winning. The fold stays the authority: its test holds a log folded by it and
// replayed by this evolve equal, row for row, as every e2e scenario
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

// Expense-project's domain event: an expense filed under a project.
export type Event = { type: 'rebilled'; n: number; expense: string; project: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { rebilled: 1 } as const satisfies Versions<Event>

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
    throw new Error(`expense-project: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  return op === 'expense-project:expense:rebill' ? { type: 'rebilled', n, expense: String(p.expense), project: String(p.project) } : null
}

// The state after an event, from the one before it, as its fold writes
// it: the expense under the project it names, replacing any it was
// under; a fresh state, the one before it unchanged.
export function evolve(before: Map<string, Rebill>, e: Event): Map<string, Rebill> {
  const s = new Map(before)
  s.set(e.expense, { expense: e.expense, project: e.project })
  return s
}

// The filings the log's founding, its first entry, carries, by expense;
// none for any other entry.
export function carried(entry: Entry): Map<string, Rebill> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'expense_project.rebill')?.rows ?? []
  return new Map(rows.map((r) => [String(r.expense), { expense: String(r.expense), project: String(r.project) }]))
}

// The filings a log's settled entries make, in order: from the filings
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Rebill> {
  let state = new Map<string, Rebill>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

// What a write of expense-project's panel on an expense's page would
// leave what it shows, as the page shows at once while the write is under
// way (immediate intent): File, the entry its command would log for the
// project its form names, `by.fields.project`, by `actor` on `day`, read
// as `event` reads it and evolved on the filing shown, the same evolve
// replay equality holds equal to the fold: the expense filed under that
// project, replacing any it was under, one Restricted to its reader too,
// which the panel and its related name by its title among the live
// projects it offers. The panel's data
// names no expense, so the filing is evolved by a key of its own. Null
// for the coop's own, no project, and one it does not offer, which show
// once they settle, and for any other write. Whether the actor may file
// it, their own expense under a live project, is its rules' and its
// guard's, which still decide.
export function intended(action: string, f: Filed, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Filed | null {
  const project = f.projects.find((p) => p.id === one(by.fields.project))
  if (action !== 'rebill' || !project) {
    return null
  }
  const shown = new Map<string, Rebill>(f.project ? [['', { expense: '', project: f.project }]] : [])
  const e = event({ n: 0, op: 'expense-project:expense:rebill', actor: by.actor, date: by.day, payload: { expense: '', project: project.id }, v: versions })!
  const next = evolve(shown, e).get('')
  return next?.project === project.id ? { ...f, project: project.id, title: project.title, restricted: false } : null
}
