import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// The agents' mandates evolved from circle-person's own domain events
// (architecture.md, "One command"): granted, renewed and revoked, as its
// folds write them (`server/drivers/pg/004-mandate.sql`). The fold stays
// the authority: its test holds a log folded by it and replayed by this
// evolve equal, row for row.

// An entry of the log, as evolve reads it: `v` the version of each
// domain event its op makes, as the notary stamped it (`$v`).
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
  v: Readonly<Record<string, number>>
}

// An agent's mandate as evolve holds it, its days `YYYY-MM-DD`: `until`
// the first day it no longer holds, its last grant's or renewal's day
// plus its term and one.
export interface AgentMandate {
  agent: string
  circle: string
  scope: string | null
  term: number
  granted: string
  renewed: string | null
  until: string
  revoked: string | null
}

export type Event =
  | { type: 'mandated'; n: number; agent: string; circle: string; scope: string | null; term: number; date: string }
  | { type: 'renewed'; n: number; agent: string; date: string }
  | { type: 'withdrawn'; n: number; agent: string; date: string }

// Each domain event's version, frozen once written (architecture.md,
// "Domain events over time").
export const versions = { mandated: 1, renewed: 1, withdrawn: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next; none while
// every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

const ops: Record<string, Event['type']> = {
  'circle-person:mandate:grant': 'mandated',
  'circle-person:mandate:renew': 'renewed',
  'circle-person:mandate:revoke': 'withdrawn',
}

// The day `days` whole days after `day`, both `YYYY-MM-DD`.
export const after = (day: string, days: number): string => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// Whether a mandate holds on `day`: before its end, and not revoked by
// the day.
export const holds = (m: AgentMandate | null | undefined, day: string): boolean =>
  !!m && m.until > day && (m.revoked === null || m.revoked > day)

const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`circle-person: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The domain event an entry of the log is, or null for another slice's.
export function event(entry: Entry): Event | null {
  const type = ops[entry.op]
  const p = entry.payload
  const agent = String(p.agent)
  if (type === 'mandated') {
    return { type, n: entry.n, agent, circle: String(p.circle), scope: p.scope == null ? null : String(p.scope), term: Number(p.term), date: entry.date }
  }
  return type ? { type, n: entry.n, agent, date: entry.date } : null
}

// The state after an event, from the one before it, as its fold writes
// it: a grant replaces the agent's mandate, a past revocation with it; a
// renewal moves its end; a revocation marks its day, once.
export function evolve(before: Map<string, AgentMandate>, e: Event): Map<string, AgentMandate> {
  const s = new Map(before)
  const was = s.get(e.agent)
  if (e.type === 'mandated') {
    s.set(e.agent, { agent: e.agent, circle: e.circle, scope: e.scope, term: e.term, granted: e.date, renewed: null, until: after(e.date, e.term + 1), revoked: null })
  } else if (was && e.type === 'renewed') {
    s.set(e.agent, { ...was, renewed: e.date, until: after(e.date, was.term + 1) })
  } else if (was && e.type === 'withdrawn' && was.revoked === null) {
    s.set(e.agent, { ...was, revoked: e.date })
  }
  return s
}

// The agents' mandates the log's founding carries; none for any other
// entry.
export function carried(entry: Entry): Map<string, AgentMandate> | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = tables.find((t) => t.table === 'circle_person.agent_mandate')?.rows ?? []
  const text = (v: unknown) => (v == null ? null : String(v).slice(0, 10))
  return new Map(rows.map((r) => [String(r.agent), {
    agent: String(r.agent), circle: String(r.circle), scope: text(r.scope), term: Number(r.term),
    granted: text(r.granted)!, renewed: text(r.renewed), until: text(r.until)!, revoked: text(r.revoked),
  }]))
}

// The agents' mandates a log's settled entries make, in order.
export function replay(entries: Iterable<Entry>): Map<string, AgentMandate> {
  let state = new Map<string, AgentMandate>()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
