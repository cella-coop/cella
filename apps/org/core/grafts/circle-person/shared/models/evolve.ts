import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// The agents' operators, the agents' mandates and the support mandates
// evolved from circle-person's own domain events (architecture/record-changes.md, "One
// command"): an agent brought in, its mandate granted, renewed and
// revoked, and a support mandate granted and ended, as its folds write
// them (`server/drivers/pg/004-mandate.sql`, `005-support.sql`,
// `006-agent.sql`). The fold stays the authority: its tests hold a log
// folded by it and replayed by this evolve equal, row for row.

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

// An agent's operator as evolve holds it: the agent, its owning circle,
// exactly one of the person and the grantee, a role or a circle, that
// operate it, and the day the write that brought it in was made.
export interface Operator {
  agent: string
  circle: string
  person: string | null
  grantee: string | null
  added: string | null
}

// A support mandate as evolve holds it, its days `YYYY-MM-DD`: `until` the
// first day it no longer holds, `revoked` the day a motion ended it.
export interface SupportMandate {
  person: string
  circle: string
  role: string
  organisation: string
  granted: string
  until: string
  revoked: string | null
}

// What circle-person's events evolve: each agent's operator and mandate,
// by agent, and each support mandate, by its person, who holds one at a
// time (`supportKey`).
export interface Mandates {
  operators: Map<string, Operator>
  agents: Map<string, AgentMandate>
  supports: Map<string, SupportMandate>
}

// No mandate at all, as before a log's first entry.
export const none = (): Mandates => ({ operators: new Map(), agents: new Map(), supports: new Map() })

// A support mandate's key: its person, as its table's.
export const supportKey = (s: { person: string }): string => s.person

export type Event =
  | { type: 'added'; n: number; agent: string; circle: string; operated: string; date: string }
  | { type: 'mandated'; n: number; agent: string; circle: string; scope: string | null; term: number; date: string }
  | { type: 'renewed'; n: number; agent: string; date: string }
  | { type: 'withdrawn'; n: number; agent: string; date: string }
  | { type: 'supported'; n: number; person: string; circle: string; role: string; organisation: string; until: string; date: string }
  | { type: 'unsupported'; n: number; person: string; circle: string; role: string; date: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { added: 1, mandated: 1, renewed: 1, withdrawn: 1, supported: 1, unsupported: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next; none while
// every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

const ops: Record<string, Event['type']> = {
  'circle-person:agent:add': 'added',
  'circle-person:mandate:grant': 'mandated',
  'circle-person:mandate:renew': 'renewed',
  'circle-person:mandate:revoke': 'withdrawn',
  'circle-person:support:grant': 'supported',
  'circle-person:support:end': 'unsupported',
}

// The day `days` whole days after `day`, both `YYYY-MM-DD`.
export const after = (day: string, days: number): string => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// Whether a mandate, an agent's or a support mandate, holds on `day`:
// before its end, and not revoked by the day.
export const holds = (m: { until: string; revoked: string | null } | null | undefined, day: string): boolean =>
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
  if (type === 'supported' || type === 'unsupported') {
    const held = { n: entry.n, person: String(p.person), circle: String(p.circle), role: String(p.role), date: entry.date }
    return type === 'supported' ? { type, ...held, organisation: String(p.organisation), until: String(p.until) } : { type, ...held }
  }
  const agent = String(p.agent)
  if (type === 'added') {
    return { type, n: entry.n, agent, circle: String(p.circle), operated: String(p.operated), date: entry.date }
  }
  if (type === 'mandated') {
    return { type, n: entry.n, agent, circle: String(p.circle), scope: p.scope == null ? null : String(p.scope), term: Number(p.term), date: entry.date }
  }
  return type ? { type, n: entry.n, agent, date: entry.date } : null
}

// The state after an event, from the one before it, as its folds write
// it: an agent brought in has its operator, the person or the grantee its
// entry names, added on its day, and one brought in twice is refused, as
// the table's key refuses it. An agent's grant replaces its mandate, a
// past revocation with it; a renewal moves its end; a revocation marks
// its day, once. A support mandate's grant replaces the person's,
// whatever its circle and role, a past end with it; its end marks its
// day, once, on the person's in the circle and role it names.
export function evolve(before: Mandates, e: Event): Mandates {
  if (e.type === 'added') {
    if (before.operators.has(e.agent)) {
      throw new Error(`circle-person: entry ${e.n} brings in ${e.agent}, which is already there`)
    }
    const person = e.operated.startsWith('person:') ? e.operated.slice(7) : null
    const grantee = person === null ? e.operated.slice(e.operated.indexOf(':') + 1) : null
    const operators = new Map(before.operators).set(e.agent, { agent: e.agent, circle: e.circle, person, grantee, added: e.date })
    return { ...before, operators }
  }
  if (e.type === 'supported' || e.type === 'unsupported') {
    const supports = new Map(before.supports)
    const key = supportKey(e)
    const was = supports.get(key)
    if (e.type === 'supported') {
      supports.set(key, { person: e.person, circle: e.circle, role: e.role, organisation: e.organisation, granted: e.date, until: e.until, revoked: null })
    } else if (was && was.circle === e.circle && was.role === e.role && was.revoked === null) {
      supports.set(key, { ...was, revoked: e.date })
    }
    return { ...before, supports }
  }
  const agents = new Map(before.agents)
  const was = agents.get(e.agent)
  if (e.type === 'mandated') {
    agents.set(e.agent, { agent: e.agent, circle: e.circle, scope: e.scope, term: e.term, granted: e.date, renewed: null, until: after(e.date, e.term + 1), revoked: null })
  } else if (was && e.type === 'renewed') {
    agents.set(e.agent, { ...was, renewed: e.date, until: after(e.date, was.term + 1) })
  } else if (was && e.type === 'withdrawn' && was.revoked === null) {
    agents.set(e.agent, { ...was, revoked: e.date })
  }
  return { ...before, agents }
}

// The operators and mandates the log's founding carries, an agent's and
// support's; none for any other entry.
export function carried(entry: Entry): Mandates | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const text = (v: unknown) => (v == null ? null : String(v).slice(0, 10))
  const agents = new Map(rows('circle_person.agent_mandate').map((r) => [String(r.agent), {
    agent: String(r.agent), circle: String(r.circle), scope: text(r.scope), term: Number(r.term),
    granted: text(r.granted)!, renewed: text(r.renewed), until: text(r.until)!, revoked: text(r.revoked),
  }]))
  const supports = new Map(rows('circle_person.support_mandate').map((r) => {
    const s: SupportMandate = {
      person: String(r.person), circle: String(r.circle), role: String(r.role), organisation: String(r.organisation),
      granted: text(r.granted)!, until: text(r.until)!, revoked: text(r.revoked),
    }
    return [supportKey(s), s]
  }))
  const operators = new Map(rows('circle_person.operator').map((r) => [String(r.agent), {
    agent: String(r.agent), circle: String(r.circle), person: r.person == null ? null : String(r.person),
    grantee: r.grantee == null ? null : String(r.grantee), added: text(r.added),
  }]))
  return { operators, agents, supports }
}

// The mandates a log's settled entries make, in order.
export function replay(entries: Iterable<Entry>): Mandates {
  let state = none()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
