import type { Outcome } from '@cella/org-actions'
import { personal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Propose, Proposed } from '../../shared/models/motion.ts'
import type { Open } from '../ports/index.ts'

const op = 'motion:motion:propose' satisfies keyof typeof actions

// Proposes a motion on the verdict date with the actions it decides,
// numbered the year's next (`m-2026-013`) under a lock on the numbering,
// so two proposals at once take two numbers, as its author: the role the
// proposal names, which `motion.authored` holds its proposer to holding
// that day, or else its circle. Its proposer is the person the write is
// for. Its procedure is the one the
// write gives it, which the graft knowing its requirements fixes, or
// consent; its method is its procedure's, which a foreign key keeps, and
// its ballot the one the proposal names or else the procedure's; and its
// roll is fixed in the same write, those its procedure calls (`motion.fix`,
// which `motion.fixed` checks); `motion.proposes` checks the write made it, the
// graft registering each action's kind checks the action, and the actor
// must sit in the circle (`motion.sits`). A graft that does more in the
// same write, as membership-motion fixes the procedure, runs this state
// inside its own. The title and the text are the proposer's words: the log commits
// to them and the vault keeps them. It reaches the database only through
// the Motions port, which `open` opens on the write's transaction.
export function proposing(input: Propose, open: Open): Write<Proposed> {
  const procedure = input.procedure ?? 'consent'
  let proposer = ''
  return {
    op,
    request: input,
    state: async (tx) => {
      const motions = open(tx)
      await motions.lock()
      const made = await motions.propose({
        circle: input.circle,
        title: input.title,
        procedure,
        deadline: input.deadline,
        body: input.body,
        ballot: input.ballot ?? null,
        author: input.author ?? null,
      })
      if (!made) {
        throw new Error(`a motion is taken by a procedure of the coop’s, not “${procedure}”`)
      }
      const { proposer: by, ...proposed } = made
      proposer = by
      for (const [i, m] of input.actions.entries()) {
        await motions.act(proposed.motion, i + 1, m)
      }
      await motions.fix(proposed.motion)
      return proposed
    },
    payload: (v) => ({
      motion: v.motion,
      circle: input.circle,
      author: v.author,
      procedure,
      ballot: v.ballot,
      deadline: input.deadline,
      title: personal('motion.motion.title', proposer, input.title),
      body: personal('motion.motion.body', proposer, input.body),
      actions: input.actions,
    }),
  }
}

export async function propose(input: Propose, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Proposed>> {
  return write(deps, proposing(input, open))
}
