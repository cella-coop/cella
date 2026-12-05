import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Adopt, Adopted } from '../../shared/models/terms.ts'
import type { Open } from '../ports/index.ts'

const op = 'returns:terms:adopt' satisfies keyof typeof actions

// Copies the work share rule a passed motion adopted into the terms its
// values make, on the verdict date, citing the motion: motion-returns
// carries it once the adoption settles. The guards decide:
// `returns.copies` that the terms are what the rule marks,
// `returns.adopts` that they divide the whole work share and govern no
// year already approved, motion-returns's that the motion adopted the
// rule, and membership-motion's that it passed. Adopted terms
// never change. It reaches the database only through the Returns port.
export async function adopt(input: Adopt, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Adopted>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const { terms, adopted } = await open(tx).adopt(input.policy)
      return { ...input, terms, adopted }
    },
    payload: (v) => ({ ...v }),
  })
}
