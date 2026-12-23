import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { words } from '@cella/org-models'
import { enrolling, revoking } from '@cella/org-person/api'
import { actions, type Enrol, type Unenrol } from '../../shared/models/commands.ts'
import { named } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'circle-person:device:enrol'
const unop = 'circle-person:device:unenrol'

// What an enrolment logs: the agent, its owning circle, which core's
// guard on the power reads, the key enrolled and the algorithm it is in; its
// label goes in as its commitment.
export interface Enrolled {
  agent: string
  circle: string
  key: string
  alg: string
}

// Enrols a device for an agent, by whoever answers for its operator: the
// key `cella mcp` names, whose private half the OS keystore keeps, in the
// algorithm the enrolment names. Load: the agent, one that is none refused
// before anything is written. Then person's published write enrols it,
// on the verdict date and by no device of the agent's, an enrolment
// naming no algorithm, a key not of the algorithm it names and a key enrolled
// already, to anyone, refused. Who may make it is the notary's
// to judge (`circle_person.enrols`): whoever answers for the agent's
// operator, never the agent itself, so a taken key enrols no other.
const enrolment = (input: Enrol, open: Open): Write<Enrolled> => {
  const key = String(input.key ?? '').trim().toLowerCase()
  const alg = String(input.alg ?? '').trim()
  const label = String(input.label ?? '').trim() || 'cella mcp'
  return {
    op,
    // The key and its algorithm as the payload restates them, so the operator
    // signs those.
    request: { ...input, key, alg, label },
    state: async (tx) => {
      const { agent } = await open(tx).load(String(input.agent ?? ''))
      if (!agent) {
        const { reason, fix } = words(named, {})
        throw refusal(reason, fix)
      }
      await enrolling(tx, { address: agent.address, key, alg: alg as Enrol['alg'], label })
      return { agent: agent.address, circle: agent.circle, key, alg }
    },
    payload: (v) => ({ ...v, label: personal('person.device.label', v.agent, label) }),
  }
}

// Enrols agents' devices, a call of them, each its own, as its label
// declares.
export function enrol(items: readonly Enrol[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Enrolled>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => enrolment(i, open)))
}

// What a revocation logs: the agent, its owning circle, the key and the
// day it was revoked.
export interface Unenrolled {
  agent: string
  circle: string
  key: string
  revoked: string
}

// Revokes an agent's device, by whoever answers for its operator, so the
// next write its key signs is refused. Load: the agent, one that is none
// refused. Then person's published write revokes it on the verdict date,
// one not the agent's or revoked already refused. Who may make it is the
// notary's to judge (`circle_person.unenrols`), as an enrolment's.
const unenrolment = (input: Unenrol, open: Open): Write<Unenrolled> => {
  const key = String(input.key ?? '').trim().toLowerCase()
  return {
    op: unop,
    request: { ...input, key },
    state: async (tx) => {
      const { agent } = await open(tx).load(String(input.agent ?? ''))
      if (!agent) {
        const { reason, fix } = words(named, {})
        throw refusal(reason, fix)
      }
      const { revoked } = await revoking(tx, { address: agent.address, key })
      return { agent: agent.address, circle: agent.circle, key, revoked }
    },
    payload: (v) => ({ ...v }),
  }
}

// Revokes agents' devices, a call of them, each its own.
export function unenrol(items: readonly Unenrol[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Unenrolled>> {
  return call(deps, unop, atomic(actions[unop], o.atomic), items.map((i) => unenrolment(i, open)))
}
