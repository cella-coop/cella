import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Project-task's state evolved from its own domain events
// (architecture.md, "One command"): the project, and the milestone, each
// task is filed under, by a filing or by a task made already in a
// project, read by project-task's own payload keys, `task`, `project` and
// `milestone`, the last filing of a task winning. The task is the task
// feat's evolve's to make, from the same creation; this evolve makes only
// the filing, and a creation naming no project files nothing. A filing's
// circle, which no entry names, it leaves out. The folds stay the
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

// A filing as evolve holds it: the task, its project and the number of
// one of its milestones, or null.
export interface Filing {
  task: string
  project: string
  milestone: number | null
}

// Project-task's domain event: a task filed under a project, by a filing
// or by its creation in the project.
export type Event = { type: 'filed'; n: number; task: string; project: string; milestone: number | null }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { filed: 1 } as const satisfies Versions<Event>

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
    throw new Error(`project-task: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const milestone = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

// The domain event an entry of the log is, or null for one that files no
// task: another slice's, or a creation naming no project, as its folds
// read it (`project_task.fold_create`).
export function event(entry: Entry): Event | null {
  const { n, op, payload: p } = entry
  if (op !== 'project-task:task:file' && !(op === 'task:task:create' && p.project !== null && p.project !== undefined)) {
    return null
  }
  return { type: 'filed', n, task: String(p.task), project: String(p.project), milestone: milestone(p.milestone) }
}

// The state after an event, from the one before it, as its folds write
// it: the task under the project and milestone it names, moving it from
// any it was under; a fresh state, the one before it unchanged.
export function evolve(before: Map<string, Filing>, e: Event): Map<string, Filing> {
  const s = new Map(before)
  s.set(e.task, { task: e.task, project: e.project, milestone: e.milestone })
  return s
}

// The filings the log's founding, its first entry, carries, by task; none
// for any other entry.
export function carried(entry: Entry): Map<string, Filing> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'project_task.filing')?.rows ?? []
  return new Map(rows.map((r) => [String(r.task), { task: String(r.task), project: String(r.project), milestone: milestone(r.milestone) }]))
}

// The filings a log's settled entries make, in order: from the filings
// its founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it.
export function replay(entries: Iterable<Entry>): Map<string, Filing> {
  let state = new Map<string, Filing>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
