import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, TERM, type Grant, type Kept } from '../../shared/models/actions.ts'
import { evolve, holds, none, versions, event, type AgentMandate } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'

// What each write logs: the agent, its owning circle, which core's guard
// on the power reads, and a grant's scope and term.
export interface Logged {
  agent: string
  circle: string
  scope?: string | null
  term?: number
}

// Reads a grant's term, whole days, 1 to the cap, its default where the
// grant names none.
function term(given: Grant['term']): number {
  if (given === undefined || given === null || String(given).trim() === '') {
    return TERM.default
  }
  const t = Number(String(given).trim())
  if (!Number.isInteger(t) || t < 1 || t > TERM.cap) {
    throw refusal(`an agent's mandate holds 1 to ${TERM.cap} whole days: grant it for fewer`)
  }
  return t
}

// Evolves the mandate loaded by the event the write is, by the actor on
// the verdict date, and appends what evolve leaves.
const evolved = (was: AgentMandate | null, agent: string, op: keyof typeof actions, today: string, payload: Record<string, unknown>): AgentMandate => {
  const e = event({ n: 0, op, actor: '', date: today, payload: { agent, ...payload }, v: versions })!
  return evolve({ ...none(), agents: new Map(was ? [[agent, was]] : []) }, e).agents.get(agent)!
}

// Loads, evolves and appends (architecture.md, "Handlers") each of the
// three: the agent and its mandate loaded, an agent that is none refused
// before anything is written; the write read as its domain event and
// evolved on the mandate loaded; and the mandate evolve leaves appended.
// Who may make it is the notary's to judge: whoever answers for the
// agent's operator grants and revokes (`circle_person.grants`,
// `revokes`), the agent alone renews (`renews`), and core's agent check
// refuses an agent's write, its renewal among them, where it holds no
// mandate in force (`unmandated`).
const keeping = (op: keyof typeof actions, input: Grant | Kept, open: Open): Write<Logged> => ({
  op,
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const { agent, mandate, actor, today } = await port.load(String(input.agent ?? ''))
    if (!agent) {
      throw refusal('the write names no agent: an agent\'s mandate is an agent\'s')
    }
    if (op === 'circle-person:mandate:grant') {
      const g = input as Grant
      const scope = g.scope ? String(g.scope) : null
      const next = evolved(mandate, agent.address, op, today, { circle: agent.circle, scope, term: term(g.term) })
      await port.put(next)
      return { agent: agent.address, circle: agent.circle, scope, term: next.term }
    }
    if (op === 'circle-person:mandate:renew') {
      if (actor !== agent.address) {
        throw refusal('an agent renews its own mandate alone, by its own key: its operator grants it')
      }
      if (!holds(mandate, today)) {
        throw refusal('the agent holds no agent\'s mandate in force, and one past its end or revoked is renewed by no one: its operator grants it again')
      }
      await port.put(evolved(mandate, agent.address, op, today, {}))
      return { agent: agent.address, circle: agent.circle }
    }
    if (!mandate) {
      throw refusal('the agent holds no mandate to revoke')
    }
    if (mandate.revoked !== null && mandate.revoked < today) {
      throw refusal(`the agent's mandate was revoked on ${mandate.revoked} already`)
    }
    await port.put(evolved(mandate, agent.address, op, today, {}))
    return { agent: agent.address, circle: agent.circle }
  },
  payload: (v) => ({ ...v }),
})

// Grants agents their mandates, renews or revokes them, a call of them,
// each its own, as their labels declare.
export function grant(items: readonly Grant[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Logged>> {
  const op = 'circle-person:mandate:grant'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => keeping(op, i, open)))
}

export function renew(items: readonly Kept[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Logged>> {
  const op = 'circle-person:mandate:renew'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => keeping(op, i, open)))
}

export function revoke(items: readonly Kept[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Logged>> {
  const op = 'circle-person:mandate:revoke'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => keeping(op, i, open)))
}
