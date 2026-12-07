import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { OpenPeriod, PeriodOpened } from '../../shared/models/period.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:period:open' satisfies keyof typeof actions

// Opens a period, so entries dated in it post; opening one already open
// changes nothing. Whether it may open, after the latest and with no gap,
// is `account.opens`'s. The payload names the period's circle, read from it
// once opened, which the guards read; a period not there once opened is
// refused, in `account.opens`' words.
export async function open(input: OpenPeriod, deps: Deps, books: Open): Promise<Outcome<(typeof actions)[typeof op], PeriodOpened>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const port = books(tx)
      await port.open(input.month)
      const circle = await port.circle('period', input.month)
      if (!circle) {
        throw refusal(`no period ${input.month}`)
      }
      return { month: input.month, circle }
    },
    payload: (v) => ({ ...v }),
  })
}
