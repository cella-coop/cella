import type { Outcome } from '@cella/org-commands'
import { done, refusal, write, type Deps, type Done } from '@cella/org-db'
import { adopt } from '@cella/org-proposal/api'
import type { actions } from '../../shared/models/commands.ts'
import type { Consider, Considered } from '../../shared/models/consideration.ts'
import type { Open } from '../ports/index.ts'
import { loading } from './motion.ts'

type Command = keyof typeof actions

// Has a choice weigh a proposal among the others, at a revision, on
// the verdict date, in the motion's circle, which the payload names for
// the power's guard. `motion_proposal.considers` refuses it once the
// motion has a stance or is closed, for a proposal not open, at a
// revision not its latest, or weighed by another open motion, each saying
// what would let it; a motion not there, or one its actor cannot read, is
// refused as it loads.
export async function consider(input: Consider, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['motion-proposal:proposal:consider'], Considered>> {
  return write(deps, {
    op: 'motion-proposal:proposal:consider' satisfies Command,
    request: input,
    load: loading(input.motion, open),
    state: async (tx) => {
      const port = open(tx)
      const circle = await port.circleOf(input.motion)
      if (!circle) {
        throw refusal(`no motion ${input.motion}`)
      }
      const considered = await port.consider(input.motion, input.proposal, input.revision)
      return { ...input, circle, considered: considered ?? '' }
    },
    payload: (v) => ({ ...v }),
  })
}

// What follows a passing motion's close: the proposal it adopts, adopted
// at the revision it weighs by the proposal feat's write, an effect citing
// the close and the motion, its actor whoever closed it; for a choice, the
// one its count chose alone, where it carries against keeping things as
// they are. A motion that did not pass, adopts none, or whose choice is
// tied or keeps things as they are, makes no write; the proposals it
// weighed stand open, not adopted, revisable for a later motion.
export async function carried(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { motion } = request as { motion: string }
  const out: Done[] = []
  for (const r of await open(deps.db).adopting(motion)) {
    out.push(done('proposal:proposal:adopt', await adopt({ proposal: r.proposal, revision: r.revision, motion }, deps)))
  }
  return out
}
