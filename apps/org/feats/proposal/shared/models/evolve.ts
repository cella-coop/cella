import type { Move, Moves, Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Page, State } from './proposal.ts'
import { status } from './status.ts'

// A proposal's state evolved from its domain events (architecture.md,
// "Lifecycles"): a proposal drafted in its lifecycle's first status, and
// published, withdrawn and adopted by its lifecycle's step, which refuses
// a move from a state not its, as its trigger refuses it; proposal's
// evolve keeps the rest of what an event changes, the motion that
// adopted it and the revision it adopted. Its authors and revisions,
// rows of their own, and its body, which a body's save folds apart, its
// evolve leaves out. The folds stay
// the authority: its test holds a log folded by them and replayed by
// this evolve equal, proposal by proposal, as every e2e scenario folded
// holds its log (`_e2e/fold.ts`).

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

// A personal value of the proposal as the log committed to it, by the
// entry that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// A proposal as evolve makes it from the log: as `proposal.proposal`
// holds it, but its body, its title as its commitment.
export interface Evolved {
  circle: string
  id: string
  title: Committed
  joint: string | null
  state: State
  created: string
  opened: string | null
  ended: string | null
  motion: string | null
  adopted: number | null
}

// Proposal's domain events, each an entry of one of its commands read as
// its folds read it: the day is the entry's date. An erasure of a
// proposal's profile data takes its title's commitment, as its fold
// takes it (`cella.fold_erasures`).
export type Event =
  | { type: 'drafted'; n: number; proposal: string; circle: string; title: Commitment; joint: string | null; day: string }
  | { type: 'published' | 'withdrawn'; n: number; proposal: string; day: string }
  | { type: 'adopted'; n: number; proposal: string; day: string; motion: string; revision: number }
  | { type: 'erased'; n: number; proposal: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { drafted: 1, published: 1, withdrawn: 1, adopted: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`proposal: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const committed = (value: unknown, n: number, id: string): Committed => {
  const hex = (value as Partial<Commitment> | null)?.$commit
  if (!value || typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`proposal: entry ${n} keeps the title of ${id} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// The domain event an entry of the log is, or null for one that changes
// no proposal's row: a revision, an author added, a body's save or a
// comment.
export function event(entry: Entry): Event | null {
  const p = entry.payload
  const proposal = String(p.proposal)
  const at = { n: entry.n, proposal, day: entry.date }
  switch (entry.op) {
    case 'proposal:proposal:draft':
      return {
        type: 'drafted',
        ...at,
        circle: String(p.circle),
        title: p.title as Commitment,
        joint: typeof p.joint === 'string' ? p.joint : null,
      }
    case 'proposal:proposal:publish':
      return { type: 'published', ...at }
    case 'proposal:proposal:withdraw':
      return { type: 'withdrawn', ...at }
    case 'proposal:proposal:adopt':
      return { type: 'adopted', ...at, motion: String(p.motion), revision: Number(p.revision) }
    default:
      return null
  }
}

// The proposal after an event, from the one before it: a draft from
// none, in its lifecycle's first status, created on its day; a
// publication, a withdrawal or an adoption of a proposal that is there,
// by its lifecycle's step, an adoption keeping its motion and revision;
// an erasure taking its title's commitment.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'drafted') {
    if (s) {
      throw new Error(`proposal: entry ${e.n} drafts ${e.proposal}, which is already there`)
    }
    return {
      circle: e.circle,
      id: e.proposal,
      title: committed(e.title, e.n, e.proposal),
      joint: e.joint,
      state: status.states[0].value,
      created: e.day,
      opened: null,
      ended: null,
      motion: null,
      adopted: null,
    }
  }
  if (!s) {
    throw new Error(`proposal: entry ${e.n} has ${e.proposal} ${e.type}, which no draft made`)
  }
  switch (e.type) {
    case 'published':
      return status.step(s, 'proposal:proposal:publish', e.day)
    case 'withdrawn':
      return status.step(s, 'proposal:proposal:withdraw', e.day)
    case 'adopted':
      return { ...status.step(s, 'proposal:proposal:adopt', e.day), motion: e.motion, adopted: e.revision }
    case 'erased':
      return { ...s, title: { ...s.title, commitment: null } }
  }
}

// The proposals the log's founding, its first entry, carries, as evolve
// holds them, each as `proposal.proposal` held it but its body, its
// title the commitment the founding keeps; none for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  const or = (v: unknown) => (v === null || v === undefined ? null : String(v))
  return (tables.find((t) => t.table === 'proposal.proposal')?.rows ?? []).map((r) => ({
    circle: String(r.circle),
    id: String(r.id),
    title: committed(r.title, entry.n, String(r.id)),
    joint: or(r.joint),
    state: r.state as State,
    created: String(r.created),
    opened: or(r.opened),
    ended: or(r.ended),
    motion: or(r.motion),
    adopted: r.adopted === null || r.adopted === undefined ? null : Number(r.adopted),
  }))
}

// The proposals whose profile data entry `entry` erased, each `$erasure`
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

// The proposals a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the proposal it names. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.proposal, evolve(state.get(e.proposal) ?? null, e))
    }
    for (const id of erased(entry)) {
      const s = state.get(id)
      if (s) {
        state.set(id, evolve(s, { type: 'erased', n: entry.n, proposal: id }))
      }
    }
  }
  return state
}

// What a write of a proposal's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the proposal shown by `evolve`, the same evolve replay
// equality holds equal to the folds. The fields evolve keeps in their
// own shape, the title as its commitment, stay the page's, as do its
// authors and revisions. Null for a write that makes no event of a
// proposal it already holds, a draft, a revision, an author added or a
// body's save, for an adoption, a motion's to make, and for a move its
// lifecycle does not make from the state shown, whose refusal the
// write's answer brings. The server's guard still decides whether the
// write may be made.
export function intended(action: string, s: Page, by: { actor: string; day: string }): Page | null {
  const e = event({ n: 0, op: `proposal:proposal:${action}`, actor: by.actor, date: by.day, payload: { proposal: s.id }, v: versions })
  const move: Move | undefined = (status.moves as Moves)[`proposal:proposal:${action}`]
  if (!e || (e.type !== 'published' && e.type !== 'withdrawn') || (move && !move.from.includes(s.state))) {
    return null
  }
  const { title: _, ...next } = evolve({ ...s, title: { commitment: null, n: 0 } }, e)
  return { ...s, ...next }
}
