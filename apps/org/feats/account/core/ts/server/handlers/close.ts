import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Close, Closed } from '../../shared/models/period.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:period:close' satisfies keyof typeof actions

// Closes a period on the verdict date. The update takes the period's row,
// so a post into it waits for the close or is refused after it; whether it
// may close is `account.closes`'s. The payload names the period's circle,
// read from it, which the guards read; a month the books do not hold is
// refused before, in `account.closes`' words.
export async function close(input: Close, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Closed>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const books = open(tx)
      const circle = await books.circle('period', input.month)
      if (!circle) {
        throw refusal(`no period ${input.month}`)
      }
      return { month: input.month, closed: await books.close(input.month), circle }
    },
    payload: (v) => ({ ...v }),
  })
}
