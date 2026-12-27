import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Page, Priority, Status } from './task.ts'

// A task's state evolved from its domain events (architecture/getting-there.md,
// "Replay equality"): a task created in the status its entry names, its
// status, completion day, priority and due day each a register its
// events set as its folds set them. Its lifecycle declares no moves,
// every open status reached from every other, so no step moves it;
// evolve refuses a move to done, a completion's to make, as the table's
// CHECK refuses it. Its circle, which its entries name for the guards
// and no fold sets, its body, which a body's save folds apart, and its
// comments, mentions and reactions, rows of their own, its evolve leaves
// out. The folds stay the authority: its test holds a log folded by
// them and replayed by this evolve equal, task by task, as every e2e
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

// A personal value as the log keeps it: its commitment, in hex.
export interface Commitment {
  $commit: string
}

// A personal value of the task as the log committed to it, by the entry
// that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// A task as evolve makes it from the log: as `task.task` holds it, but
// its circle and its body, its title as its commitment.
export interface Evolved {
  id: string
  title: Committed
  status: Status
  priority: Priority
  due: string | null
  created: string
  completed: string | null
}

// Task's domain events, each an entry of one of its commands read as its
// folds read it: the day is the entry's date. A change names only what
// it sets, a due day of null clearing it. An erasure of a task's profile
// data takes its title's commitment, as its fold takes it
// (`cella.fold_erasures`).
export type Event =
  | { type: 'created'; n: number; task: string; title: Commitment; status: Status; priority: Priority; due: string | null; day: string }
  | { type: 'moved'; n: number; task: string; status: Status }
  | { type: 'completed'; n: number; task: string; day: string }
  | { type: 'changed'; n: number; task: string; priority?: Priority; due?: string | null }
  | { type: 'erased'; n: number; task: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { created: 1, moved: 1, completed: 1, changed: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`task: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const committed = (value: unknown, n: number, id: string): Committed => {
  const hex = (value as Partial<Commitment> | null)?.$commit
  if (!value || typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`task: entry ${n} keeps the title of ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

const day = (v: unknown) => (v === null || v === undefined ? null : String(v))

// The domain event an entry of the log is, or null for one that changes
// no task's row: a body's save or a comment's post, resolve or reaction.
export function event(entry: Entry): Event | null {
  const p = entry.payload
  const at = { n: entry.n, task: String(p.task) }
  switch (entry.op) {
    case 'task:task:create':
      return {
        type: 'created',
        ...at,
        title: p.title as Commitment,
        status: p.status as Status,
        priority: p.priority as Priority,
        due: day(p.due),
        day: entry.date,
      }
    case 'task:task:move':
      return { type: 'moved', ...at, status: p.status as Status }
    case 'task:task:complete':
      return { type: 'completed', ...at, day: entry.date }
    case 'task:task:set': {
      const e: Event = { type: 'changed', ...at }
      if (p.priority !== undefined && p.priority !== null) {
        e.priority = p.priority as Priority
      }
      if ('due' in p) {
        e.due = day(p.due)
      }
      return e
    }
    default:
      return null
  }
}

// The task after an event, from the one before it: a creation from
// none, in the status, priority and due day its entry names, created on
// its day; a move of a task that is there to a status short of done,
// clearing its completion day; a completion, done on its day unless
// done already; a change, the priority and due day it names; an erasure
// taking its title's commitment.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'created') {
    if (s) {
      throw new Error(`task: entry ${e.n} creates ${e.task}, which is already there`)
    }
    return {
      id: e.task,
      title: committed(e.title, e.n, e.task),
      status: e.status,
      priority: e.priority,
      due: e.due,
      created: e.day,
      completed: null,
    }
  }
  if (!s) {
    throw new Error(`task: entry ${e.n} has ${e.task} ${e.type}, which no create made`)
  }
  switch (e.type) {
    case 'moved':
      if (e.status === 'done') {
        throw new Error(`task: entry ${e.n} moves ${e.task} to done, which only a completion makes`)
      }
      return { ...s, status: e.status, completed: null }
    case 'completed':
      return { ...s, status: 'done', completed: s.completed ?? e.day }
    case 'changed':
      return { ...s, priority: e.priority ?? s.priority, due: e.due === undefined ? s.due : e.due }
    case 'erased':
      return { ...s, title: { ...s.title, commitment: null } }
  }
}

// The tasks the log's founding, its first entry, carries, as evolve
// holds them, each as `task.task` held it but its circle and its body,
// its title the commitment the founding keeps; none for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'task.task')?.rows ?? []).map((r) => ({
    id: String(r.id),
    title: committed(r.title, entry.n, String(r.id)),
    status: r.status as Status,
    priority: r.priority as Priority,
    due: day(r.due),
    created: String(r.created),
    completed: day(r.completed),
  }))
}

// The tasks whose profile data entry `entry` erased, each `$erasure` its
// payload keeps naming one as its subject, as `cella.fold_erasures`
// reads them.
export function erased(entry: Entry): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('profile')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The tasks a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the task it names. An entry's
// erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.task, evolve(state.get(e.task) ?? null, e))
    }
    for (const id of erased(entry)) {
      const s = state.get(id)
      if (s) {
        state.set(id, evolve(s, { type: 'erased', n: entry.n, task: id }))
      }
    }
  }
  return state
}

// What a write of a task's page would leave it, as the page shows at once
// while the write is under way (immediate intent): the entry its command
// would log, by `actor` on `day`, read as `event` reads it and applied to
// the task shown by `evolve`, the same evolve replay equality holds equal
// to the folds: a completion sets it done on the day, keeping the first
// day of one done already. Its title, which evolve keeps as its
// commitment, stays the page's, as do its body and its threads, which a
// completion leaves as they are. The page offers one such form, Complete;
// a move, a change and the status picked done are its properties', which
// show the value chosen at once, and a body's save and a comment are
// predicted by none. The server's guard still decides whether the write
// may be made.
const predicted = new Set(['complete'])

export function intended(action: string, s: Page, by: { actor: string; day: string }): Page | null {
  const e = predicted.has(action) ? event({ n: 0, op: `task:task:${action}`, actor: by.actor, date: by.day, payload: { task: s.id }, v: versions }) : null
  if (!e) {
    return null
  }
  const shown: Evolved = { ...s, title: { commitment: null, n: 0 } }
  const { title: _, ...next } = evolve(shown, e)
  return { ...s, ...next }
}
