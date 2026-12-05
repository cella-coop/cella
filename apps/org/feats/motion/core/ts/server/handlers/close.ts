import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Close, Closed } from '../../shared/models/motion.ts'
import type { Open } from '../ports/index.ts'

const op = 'motion:motion:close'

// The close as a write a graft may extend in its transaction, as
// membership-motion does with the admissions a passing close makes:
// closes the motion on the verdict date and fixes which stances made
// it, those received before the close's receipt, and counts its roll, the
// people of it whose seat counts that day (`motion.count`, which
// `motion.counted_roll` checks). Whether it may close is the guard's,
// `motion.closes`. It reaches the database only through the Motions
// port, which `open` opens on the write's transaction.
export function closing(input: Close, open: Open): Write<Closed> {
  return {
    op,
    request: input,
    state: async (tx) => {
      const motions = open(tx)
      const row = await motions.close(input.motion)
      await motions.count(input.motion)
      return { motion: input.motion, closed: row?.closed ?? '', cutoff: Number(row?.cutoff ?? 0) }
    },
    payload: (v) => ({ ...input, closed: v.closed, cutoff: v.cutoff }),
  }
}

export async function close(input: Close, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Closed>> {
  return write(deps, closing(input, open))
}
