import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { OpenPeriod, PeriodOpened } from '../models/period.ts'
import type { Open } from '../interfaces/index.ts'

const op = 'account:period:open' satisfies keyof typeof actions

// Opens a period, so entries dated in it post; opening one already open
// changes nothing. Whether it may open, after the latest and with no gap,
// is `account.opens`'s.
export async function open(input: OpenPeriod, deps: Deps, books: Open): Promise<Outcome<(typeof actions)[typeof op], PeriodOpened>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      await books(tx).open(input.month)
      return { month: input.month }
    },
    payload: (v) => ({ ...v }),
  })
}
