import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import { kinds, type Draft, type Drafted } from '../../shared/models/distribution.ts'
import type { Open } from '../ports/index.ts'
import { appended, decided, holding, stays } from './distribution.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Drafts a year's split, or drafts it again while it is not approved:
// loaded by its year, one approved or distributed refused at the load;
// evolved by the draft, under the id and in the currency it was first
// drafted with, its shares split from the surplus to the cent as
// `cella.allocate` splits it; judged by returns' rules; and appended only
// where its dates, surplus and shares are still as loaded, its shares
// replaced by evolve's. The append sets the basis of the terms governing
// the year, which evolve leaves out. The guards decide again:
// `returns.drafts` that the year has adopted terms and the shares make
// the whole surplus; the law's floors are judged when the assembly
// approves it. It reaches the database only through the Returns port.
// The payload names the distribution's circle, as its row holds it,
// which the guards read.
export async function draft(input: Draft, deps: Deps, open: Open): Out<'returns:distribution:draft', Drafted> {
  return write(deps, {
    op: 'returns:distribution:draft' satisfies Action,
    request: input,
    state: async (tx) => {
      const op = 'returns:distribution:draft'
      const port = open(tx)
      const { loaded: held, base, by } = await port.load({ year: input.year })
      if (held) {
        stays(held.distribution)
      }
      const below = kinds.find((k) => input[k] < 0)
      if (below) {
        throw refusal(`${input.year}'s ${below} share is below nothing`)
      }
      const id = held?.distribution.id ?? String(input.year)
      const currency = held?.distribution.currency ?? base
      const next = decided(op, holding(held), { ...input, distribution: id, currency }, id, base, by)
      const circle = await appended(port, next, id, held, true)
      return { ...input, distribution: id, currency, circle }
    },
    payload: (v) => ({ ...v }),
  })
}
