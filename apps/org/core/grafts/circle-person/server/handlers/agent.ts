import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { entering } from '@cella/org-person/api'
import { actions, type Add } from '../../shared/models/commands.ts'
import { evolve, event, none, versions } from '../../shared/models/evolve.ts'
import { rules, type Adding } from '../../shared/models/rules.ts'
import type { OpenOperators } from '../ports/index.ts'

const op = 'circle-person:agent:add'

// What bringing an agent in logs: the agent, its owning circle, which
// core's guard on the power reads, and its operator as `operator_of`
// names it; its name goes in as its commitment.
export interface Added {
  agent: string
  circle: string
  operated: string
}

// Who answers for an operator, as a reason names them, never a person:
// as `circle_person.answerer` says it of an agent that has it.
const answerer = (operated: string): string =>
  operated.startsWith('person:') ? 'the person operating it' : operated.startsWith('role:') ? `a holder of ${operated.slice(5)}` : `a seat of ${operated.slice(7)}`

// Brings an agent in, by whoever would answer for the operator it names,
// the actor where it names none. Load: who holds the address, what the
// operator is, whether the actor is an agent and answers for it, and the
// verdict date; a missing address or name, an address someone holds
// already, person or agent, and an operator that is no person of kind
// person, role or circle the coop holds, each refused before anything is
// written. Decide: the state the write would leave, judged by
// circle-person's rules, refused in their words. Evolve: the operator
// from none, as the entry will fold it. Append: the agent entered by
// person's published write, of kind agent in its owning circle, and its
// operator put. Who may make it is the notary's to judge too
// (`circle_person.adds`).
const adding = (input: Add, actor: string, open: OpenOperators): Write<Added> => {
  const agent = String(input.agent ?? '').trim()
  const name = String(input.name ?? '').trim()
  const operated = String(input.operated ?? '').trim() || `person:${actor}`
  const named = input.circle == null ? '' : String(input.circle).trim()
  return {
    op,
    // The operator and circle as the payload restates them, so the actor
    // signs that.
    request: { ...input, agent, name, operated, circle: named || null },
    state: async (tx) => {
      if (!agent) {
        throw refusal('the write names no address for the agent', 'Name an address no one holds.')
      }
      if (!name) {
        throw refusal('the write names no name for the agent', 'Name it.')
      }
      const port = open(tx)
      const l = await port.load(agent, operated, named || null)
      if (l.taken) {
        const by = l.taken === 'agent' ? 'the address is taken already, by an agent' : 'the address is taken already, by a person'
        throw refusal(by, 'Bring the agent in at an address no one holds.')
      }
      if (l.operator === null || l.operator === 'agent') {
        throw refusal('the operator it names is no person of kind person, role or circle the coop holds', 'Name one as person:address, role:id or circle:id.')
      }
      const circle = l.circle
      if (!circle) {
        throw refusal(`no circle ${named}: an agent names its owning circle by its id`, 'Choose a circle the coop has, by its id.')
      }
      const e = event({ n: 0, op, actor, date: l.today, payload: { agent, circle, operated }, v: versions })!
      const next = evolve(none(), e).operators.get(agent)!
      const state: Adding = {
        agentActor: l.agentActor,
        operated,
        kind: 'agent',
        held: operated,
        added: day(next.added!),
        answers: l.answers,
        answerer: answerer(operated),
        today: day(l.today),
      }
      const refused = decide(rules, op, state)
      if (refused) {
        const w = words(refused, state)
        throw refusal(w.reason, w.fix)
      }
      const { new: entered } = await entering(tx, { address: agent, name, kind: 'agent', circle })
      if (!entered || !(await port.put(next))) {
        throw refusal('the address is taken already', 'Bring the agent in at an address no one holds.')
      }
      return { agent, circle, operated }
    },
    payload: (v) => ({ ...v, name: personal('person.person.name', v.agent, name) }),
  }
}

// Brings agents in, a call of them, each its own, as its label declares.
export function add(items: readonly Add[], deps: Deps, open: OpenOperators, o: { atomic?: boolean } = {}): Promise<Called<Added>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => adding(i, deps.actor, open)))
}
