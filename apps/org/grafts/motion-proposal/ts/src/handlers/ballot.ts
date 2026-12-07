import type { Outcome } from '@cella/org-actions'
import { done, personal, refusal, write, type Deps, type Done } from '@cella/org-db'
import { vote } from '@cella/org-motion/api'
import type { Stance } from '@cella/org-motion/models'
import type { actions } from '../models/actions.ts'
import type { Ballot, Casted } from '../models/ballot.ts'

const op = 'motion-proposal:ballot:cast'

// A member's ballot on a choice, received now; their latest counts. On a
// secret choice its marks are personal, so the log keeps their
// commitment and the vault the marks, as a secret stance's. A ballot its
// method does not take, or off the roll, is refused by
// `motion_proposal.casts`, saying what would fix it.
export async function cast(input: Ballot, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Casted>> {
  let secret = false
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ receipt: string; secret: boolean }>(
        `INSERT INTO motion_proposal.ballot (circle, receipt, motion, member, marks, at)
         SELECT d.circle, cella.receipt(), d.id, $2, $3::jsonb::text, cella.verdict_date() FROM motion.motion d WHERE d.id = $1
         RETURNING receipt, motion.secret(motion) AS secret`,
        [input.motion, input.member, JSON.stringify(input.marks)],
      )
      if (!rows[0]) {
        throw refusal(`no motion ${input.motion}`)
      }
      secret = rows[0].secret
      return { receipt: Number(rows[0].receipt) }
    },
    payload: (c) => ({
      ...input,
      marks: secret ? personal('motion_proposal.ballot.marks', input.member, input.marks) : input.marks,
      receipt: c.receipt,
    }),
  })
}

// What follows a ballot: the stance it gives, For, or Consent under
// consent, where it puts some proposal above keeping things as they are,
// Against, or Abstain or a veto party's Object under consent, where it
// puts none there, given by the motion feat's write, so the procedure's
// quorum, share and vetoes count it as any stance.
export async function stanced(request: unknown, deps: Deps): Promise<Done[]> {
  const { motion, member, marks } = request as Ballot
  const { rows } = await deps.db.query<{ stance: Stance }>('SELECT motion_proposal.stance($1, $2, $3) AS stance', [motion, member, JSON.stringify(marks)])
  return [done('motion:motion:vote', await vote({ motion, member, stance: rows[0].stance }, deps))]
}
