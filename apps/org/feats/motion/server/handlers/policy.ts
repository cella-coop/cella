import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { adopting, ending } from './adopt.ts'
import type { Adopt, Adopted, End, Ended, Evolved } from '../../shared/models/index.ts'
import { granting, revoking } from '@cella/org-graft-circle-policy/api'
import type { Open } from '../ports/index.ts'
import type { Granted } from '@cella/org-graft-circle-policy/models'

const none: Granted = { mandate: null, revoked: [] }

// Adopts the policy a passed motion carries, and for a mandate policy
// grants its mandate, in the adoption's one transaction under one
// verdict: the motion feat's adoption, then core's copy of its
// values into `circle.mandate`. The guards of each slice judge it:
// `motion.adopts` that it is the policy the motion carries,
// `circle_policy.grants` that its mandate is as its values say, issued by its
// circle under the parent it holds, and that the mandate of the policy it
// replaces is revoked with every mandate issued under it, `circle.narrows`
// that it is narrower than that parent, or a root the assembly issued. A
// refused mandate refuses the adoption. It submits the mandate and each
// mandate it revoked.
const granted = (input: Adopt, open: Open): Write<Adopted & Granted, Evolved | null> => {
  const w = adopting(input, open)
  return {
    op: w.op,
    request: w.request,
    load: w.load,
    state: async (tx, proof, loaded) => {
      const adopted = await w.state(tx, proof, loaded)
      return { ...adopted, ...(adopted.policy ? await granting(tx, adopted.policy) : none) }
    },
    payload: (v) => ({ ...w.payload(v), mandate: v.mandate, revoked: v.revoked }),
  }
}

// Adopts the policies passed motions carry, granting their mandates, a
// call of them whole or not.
export async function adopt(items: readonly Adopt[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Adopted & Granted>> {
  const op = 'motion:policy:adopt'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => granted(i, open)))
}

// Ends the policy a passed motion names, and for a mandate policy revokes
// its mandate on the day it ends, with every mandate issued under it down
// the provenance tree, in one transaction: `motion.ends`, `circle_policy.revokes`
// and `circle.narrows` judge it, the latter two refusing an end that
// leaves a mandate issued under it standing. It submits the mandate and
// each mandate it revoked.
const revoked = (input: End, open: Open): Write<Ended & Granted, Evolved | null> => {
  const w = ending(input, open)
  return {
    op: w.op,
    request: w.request,
    load: w.load,
    state: async (tx, proof, loaded) => {
      const ended = await w.state(tx, proof, loaded)
      return { ...ended, ...(ended.policy ? await revoking(tx, ended.policy) : none) }
    },
    payload: (v) => ({ ...w.payload(v), mandate: v.mandate, revoked: v.revoked }),
  }
}

// Ends the policies passed motions name, revoking their mandates, a call
// of them whole or not.
export async function end(items: readonly End[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ended & Granted>> {
  const op = 'motion:policy:end'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => revoked(i, open)))
}
