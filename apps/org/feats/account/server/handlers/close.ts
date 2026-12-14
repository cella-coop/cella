import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Close, Closed } from '../../shared/models/period.ts'
import type { Open } from '../ports/index.ts'
import { evolved, judged, loaded, perioded } from './books.ts'

const op = 'account:period:close' satisfies keyof typeof actions

// Closes a period on the verdict date: the books' periods loaded, the
// month evolved closed and judged by `account.closes`' rules, over and
// after every period before it, then updated only where it is still
// open, its version. The update takes the period's row, so a post into
// it waits for the close or is refused after it. The payload names the
// period's circle, read from it, which the guards read; a month the
// books do not hold is refused at the load, in `account.closes`' words,
// and one closed already in the trigger's, before evolve would refuse it.
const closing = (input: Close, open: Open): Write<Closed> => ({
  op,
  request: input,
  state: async (tx) => {
    const books = open(tx)
    const { periods, by } = await books.loadPeriods()
    const s = loaded({ periods })
    const was = s.periods.get(input.month)
    const circle = await books.circle('period', input.month)
    if (!was || !circle) {
      throw refusal(`no period ${input.month}`)
    }
    if (was.closed !== null) {
      throw refusal(`${was.month} closed on ${was.closed}`)
    }
    const next = evolved(s, op, { month: input.month }, by)
    judged(op, perioded(next, input.month, by))
    const kept = next.periods.get(input.month)!
    if (!(await books.appendPeriod(kept, was))) {
      throw refusal(`${was.month} moved on since it was read`)
    }
    return { month: input.month, closed: kept.closed ?? '', circle }
  },
  payload: (v) => ({ ...v }),
})

// Closes months, a call of closes, whole or not.
export async function closePeriod(items: readonly Close[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Closed>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => closing(i, open)))
}
