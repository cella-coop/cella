import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Close, Closed } from '../../shared/models/period.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:period:close' satisfies keyof typeof actions

// Closes a period on the verdict date. The update takes the period's row,
// so a post into it waits for the close or is refused after it; whether it
// may close is `account.closes`'s.
export async function close(input: Close, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Closed>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => ({ month: input.month, closed: await open(tx).close(input.month) }),
    payload: (v) => ({ ...v }),
  })
}
