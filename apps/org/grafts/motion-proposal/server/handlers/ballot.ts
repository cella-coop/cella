import type { Outcome } from '@cella/org-commands'
import { done, personal, refusal, single, write, type Deps, type Done } from '@cella/org-db'
import { vote } from '@cella/org-motion/api'
import type { actions } from '../../shared/models/commands.ts'
import type { Ballot, Casted } from '../../shared/models/ballot.ts'
import type { Open } from '../ports/index.ts'
import { loading } from './motion.ts'

const op = 'motion-proposal:ballot:cast'

// A member's ballot on a choice, received now; their latest counts. On a
// secret choice its marks are personal, so the log keeps their
// commitment and the vault the marks, as a secret stance's. A ballot its
// method does not take, or off the roll, is refused by
// `motion_proposal.casts`, saying what would fix it; a motion not there,
// or one its member cannot read, is refused as it loads.
export async function cast(input: Ballot, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Casted>> {
  let secret = false
  return write(deps, {
    op,
    request: input,
    load: loading(input.motion, open),
    state: async (tx) => {
      const kept = await open(tx).cast(input.motion, input.member, input.marks)
      if (!kept) {
        throw refusal(`no motion ${input.motion}`)
      }
      secret = kept.secret
      return { receipt: Number(kept.receipt) }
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
export async function stanced(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { motion, member, marks } = request as Ballot
  const stance = await open(deps.db).stance(motion, member, marks)
  return [done('motion:motion:vote', await single(vote)({ motion, member, stance }, deps))]
}
