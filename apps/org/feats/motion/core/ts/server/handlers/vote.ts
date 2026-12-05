import type { Outcome } from '@cella/org-actions'
import { personal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Cast, Vote } from '../../shared/models/motion.ts'
import type { Open } from '../ports/index.ts'

const op = 'motion:motion:vote'

// A member's stance, received now; their stance with the highest receipt
// counts. Logged as a single-entry batch until batching arrives; on a
// secret ballot the stance is personal, so the log keeps its commitment
// and the vault the stance. A stance on a closed motion is refused by
// the feat's trigger; one for another member by `motion.own_stance`, and
// one off the roll by the membership-motion graft's guard, each as
// Refused. It reaches the database only through the Motions port, which
// `open` opens on the write's transaction.
export async function vote(input: Vote, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Cast>> {
  let secret = false
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const cast = await open(tx).vote(input.motion, input.member, input.stance)
      secret = cast.secret
      return { receipt: Number(cast.receipt) }
    },
    payload: (cast) => ({
      ...input,
      stance: secret ? personal('motion.vote.stance', input.member, input.stance) : input.stance,
      receipt: cast.receipt,
    }),
  })
}
