import type { Outcome } from '@cella/org-actions'
import { done, write, type Deps, type Done } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { Chose, Choosing } from '../models/ballot.ts'

const op = 'motion-proposal:choices:adopt'

// A choice policy's values, copied into the choices they make in the
// adoption's transaction, from the day the rule applies; values that
// make none are refused by `motion_proposal.choices_from`, saying why.
export async function choose(input: Choosing, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Chose>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      await tx.query('SELECT motion_proposal.choices_from($1)', [input.policy])
      return { ...input }
    },
    payload: (v) => ({ ...v }),
  })
}

// What follows a policy's adoption: a rule marking a `choice_…` value is
// copied into the choices, a write of its own citing the motion that
// adopted it. Any other policy is copied nothing.
export async function adopted(request: unknown, deps: Deps): Promise<Done[]> {
  const { motion, n } = request as { motion: string; n: number }
  const policy = `${motion}/${n}`
  const { rows } = await deps.db.query<{ reads: boolean }>(
    `SELECT motion_proposal.reads(motion_proposal.marked_by(p.id)) AS reads FROM policy.policy p WHERE p.id = $1 AND p.kind = 'rule'`,
    [policy],
  )
  if (!rows[0]?.reads) {
    return []
  }
  return [done(op, await choose({ policy, motion }, deps))]
}
