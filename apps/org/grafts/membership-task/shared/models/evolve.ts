import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Membership-task's state evolved from its own domain events
// (architecture.md, "One command"): who does each task, by the task its
// entry names, read by membership-task's own payload keys, `task` and
// `member`, the last assignment of a task winning and one naming no
// member taking the task from whoever had it. The task is the task feat's
// evolve's to make and the member membership's; this evolve makes only
// the assignment. An assignment's circle, which no entry names, it leaves
// out. The fold stays the authority: its test holds a log folded by it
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

// An assignment as evolve holds it: the task and the member who does it.
export interface Assignee {
  task: string
  member: string
}

// Membership-task's domain event: a task given to a member, or taken from
// whoever had it where the member is null.
export type Event = { type: 'assigned'; n: number; task: string; member: string | null }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { assigned: 1 } as const satisfies Versions<Event>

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
    throw new Error(`membership-task: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'membership-task:task:assign') {
    return null
  }
  return { type: 'assigned', n, task: String(p.task), member: p.member === null || p.member === undefined ? null : String(p.member) }
}

// The state after an event, from the one before it, as its fold writes
// it: the task given to the member it names, replacing whoever had it, or
// taken from them where it names none; a fresh state, the one before it
// unchanged.
export function evolve(before: Map<string, Assignee>, e: Event): Map<string, Assignee> {
  const s = new Map(before)
  if (e.member === null) {
    s.delete(e.task)
  } else {
    s.set(e.task, { task: e.task, member: e.member })
  }
  return s
}

// The assignments the log's founding, its first entry, carries, by task;
// none for any other entry.
export function carried(entry: Entry): Map<string, Assignee> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'membership_task.assignment')?.rows ?? []
  return new Map(rows.map((r) => [String(r.task), { task: String(r.task), member: String(r.member) }]))
}

// The assignments a log's settled entries make, in order: from the
// assignments its founding carried, each event upcast from the version
// its entry was written at to the latest and evolved on the state before
// it.
export function replay(entries: Iterable<Entry>): Map<string, Assignee> {
  let state = new Map<string, Assignee>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
