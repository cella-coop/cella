import type { Outcome } from '@cella/org-commands'
import { done, write, type Deps, type Done } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import type { Chose, Choosing } from '../../shared/models/ballot.ts'
import type { Open } from '../ports/index.ts'

const op = 'motion-proposal:choices:adopt'

// A choice policy's values, copied into the choices they make in the
// adoption's transaction, from the day the rule applies; values that
// make none are refused by `motion_proposal.choices_from`, saying why.
export async function choose(input: Choosing, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Chose>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      await open(tx).choose(input.policy)
      return { ...input }
    },
    payload: (v) => ({ ...v }),
  })
}

// What follows a policy's adoption: a rule marking a `choice_…` value is
// copied into the choices, a write of its own citing the motion that
// adopted it. Any other policy is copied nothing.
export async function adopted(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { motion, n } = request as { motion: string; n: number }
  const policy = `${motion}/${n}`
  if (!(await open(deps.db).reads(policy))) {
    return []
  }
  return [done(op, await choose({ policy, motion }, deps, open))]
}
