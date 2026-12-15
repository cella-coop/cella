import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Membership-motion's state evolved from its own domain events
// (architecture.md, "One command"): what each change a closed motion
// carried out replaced, one row for the first settled change of core's
// circles naming the motion and carrying a `was`, read by the graft's own
// keys of the change's payload, `motion`, `role` or `circle`, `group`,
// `item` or `feature`, and `was`. The change is core's circles' evolve's
// to make, from the same entry, and the motion the motion feat's; this
// evolve makes only the row. A row's circle, the motion's, which no
// change names, it leaves out. An application's motion is the motion
// feat's evolve's to propose, from the proposal its entry carries, and
// the founding folds no row of its own: the rows it carries, `carried`
// reads. The folds stay the authority: its test holds a log folded by
// them and replayed by this evolve equal, row for row, as every e2e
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

// What a change replaced as evolve holds it: the motion that carried it,
// the change's op, the circle or role it changed, the group, item or
// feature it set, or none, `''`, and the value it replaced.
export interface Replaced {
  motion: string
  op: string
  subject: string
  what: string
  was: unknown
}

// The changes of core's circles a motion carries out that say what they
// replaced (`membership_motion.fold_replaced`, 019-replaced.sql).
export const changes = ['circle:circle:amend', 'circle:circle:arrange', 'circle:circle:show', 'circle:circle:hide-item', 'circle:circle:enable', 'circle:role:amend'] as const

// Membership-motion's domain event: a change a motion carried out, and
// what it replaced.
export type Event = { type: 'replaced'; n: number; motion: string; op: string; subject: string; what: string; was: unknown }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { replaced: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// A row's key, as the table's primary key holds it.
export const kept = (r: Pick<Replaced, 'motion' | 'op' | 'subject' | 'what'>): string => `${r.motion} ${r.op} ${r.subject} ${r.what}`

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`membership-motion: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown): string | null => (v === undefined || v === null ? null : String(v))

// The domain event an entry of the log is, or null for one that keeps no
// row: another slice's, or a change naming no motion or carrying no
// `was`, as its fold reads it (`membership_motion.keep_replaced`).
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (!(changes as readonly string[]).includes(op) || text(p.motion) === null || !('was' in p)) {
    return null
  }
  const subject = text(p.role) ?? text(p.circle)
  if (subject === null) {
    return null
  }
  return { type: 'replaced', n, motion: String(p.motion), op, subject, what: text(p.group) ?? text(p.item) ?? text(p.feature) ?? '', was: p.was ?? null }
}

// The state after an event, from the one before it, as its fold writes
// it; a fresh state, the one before it unchanged. The first change of a
// motion's to a subject's group, item or feature keeps its row, and a
// later one keeps none, as the table's key holds it.
export function evolve(before: Map<string, Replaced>, e: Event): Map<string, Replaced> {
  const k = kept(e)
  if (before.has(k)) {
    return before
  }
  const s = new Map(before)
  s.set(k, { motion: e.motion, op: e.op, subject: e.subject, what: e.what, was: e.was })
  return s
}

// The rows the log's founding, its first entry, carries, by their key;
// none for any other entry.
export function carried(entry: Entry): Map<string, Replaced> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'membership_motion.replaced')?.rows ?? []
  return new Map(
    rows.map((r) => {
      const row = { motion: String(r.motion), op: String(r.op), subject: String(r.subject), what: String(r.what), was: r.was ?? null }
      return [kept(row), row]
    }),
  )
}

// What a log's settled changes replaced, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Replaced> {
  let state = new Map<string, Replaced>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
