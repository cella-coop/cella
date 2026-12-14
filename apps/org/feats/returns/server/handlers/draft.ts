import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Draft, Drafted } from '../../shared/models/distribution.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

const kinds = ['work', 'legal', 'development', 'interest'] as const

// Drafts a year's split, or drafts it again while it is not approved:
// its surplus, the basis of the terms governing the year, and each share
// at its percent, split from the surplus to the cent with
// `cella.allocate`. The guards decide: `returns.drafts` that the year has
// adopted terms and the shares make the whole surplus; the law's floors
// are judged when the assembly approves it. It reaches the database only
// through the Returns port. The payload names the distribution's circle,
// as its row holds it, which the guards read.
export async function draft(input: Draft, deps: Deps, open: Open): Out<'returns:distribution:draft', Drafted> {
  return write(deps, {
    op: 'returns:distribution:draft' satisfies Action,
    request: input,
    state: async (tx) => {
      const returns = open(tx)
      const { id, currency, circle } = await returns.draft(input.year, input.surplus)
      await returns.split(id, input.surplus, kinds, kinds.map((k) => input[k]))
      return { ...input, distribution: id, currency, circle }
    },
    payload: (v) => ({ ...v }),
  })
}
