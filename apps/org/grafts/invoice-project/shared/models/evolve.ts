import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Charged } from './charge.ts'

// Invoice-project's state evolved from its own domain events
// (architecture/record-changes.md, "One command"): the project each invoice charges, by
// the invoice its entry names, read by invoice-project's own payload
// keys, `invoice` and `project`, the last link of an invoice winning. The
// invoice is the invoice feat's evolve's to make and the project
// project feat's; this evolve makes only the charge. The fold stays the
// authority: its
// test holds a log folded by it and replayed by this evolve equal, row
// for row, as every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A charge as evolve holds it: the invoice and the project it charges.
export interface Charge {
  invoice: string
  project: string
}

// Invoice-project's domain event: an invoice linked to the project it
// charges, or moved to it.
export type Event = { type: 'charged'; n: number; invoice: string; project: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { charged: 1 } as const satisfies Versions<Event>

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
    throw new Error(`invoice-project: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'invoice-project:invoice:link') {
    return null
  }
  return { type: 'charged', n, invoice: String(p.invoice), project: String(p.project) }
}

// The state after an event, from the one before it, as its fold writes
// it: the invoice charged to the project it names, moving it from any it
// was charged to; a fresh state, the one before it unchanged.
export function evolve(before: Map<string, Charge>, e: Event): Map<string, Charge> {
  const s = new Map(before)
  s.set(e.invoice, { invoice: e.invoice, project: e.project })
  return s
}

// The charges the log's founding, its first entry, carries, by invoice;
// none for any other entry.
export function carried(entry: Entry): Map<string, Charge> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'invoice_project.charge')?.rows ?? []
  return new Map(rows.map((r) => [String(r.invoice), { invoice: String(r.invoice), project: String(r.project) }]))
}

// The charges a log's settled entries make, in order: from the charges
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Charge> {
  let state = new Map<string, Charge>()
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

// What a write of invoice-project's panel on an invoice's page would leave
// what it shows, as the page shows at once while the write is under way
// (immediate intent): Charge, the entry its command would log for the
// project its form names, `by.fields.project`, by `actor` on `day`, read
// as `event` reads it and evolved on the charge shown, the same evolve
// replay equality holds equal to the fold: the invoice charged to that
// project, moved from any it was, which the panel and the invoice's
// Project property name by its title among the projects it offers. The
// panel's data names no invoice, so the charge is evolved by a key of its
// own. Null for a project it does not offer, whose refusal the write's
// answer brings, and for any other write. The server's trigger still
// decides whether the project exists.
export function intended(action: string, c: Charged, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Charged | null {
  const project = c.projects.find((p) => p.id === one(by.fields.project))
  if (action !== 'charge' || !project) {
    return null
  }
  // A Restricted project is charged still, to one the page cannot name.
  const shown = new Map<string, Charge>(c.project ? [['', { invoice: '', project: c.project.id ?? '' }]] : [])
  const e = event({ n: 0, op: 'invoice-project:invoice:link', actor: by.actor, date: by.day, payload: { invoice: '', project: project.id }, v: versions })!
  const next = evolve(shown, e).get('')
  return next?.project === project.id ? { ...c, project } : null
}
