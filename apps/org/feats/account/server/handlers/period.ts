import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { OpenPeriod, PeriodOpened } from '../../shared/models/period.ts'
import type { Open } from '../ports/index.ts'
import { evolved, judged, loaded, perioded } from './books.ts'

const op = 'account:period:open' satisfies keyof typeof actions

// Opens a period, so entries dated in it post: the books' periods
// loaded, the month evolved open and judged by `account.opens`' rules,
// after the latest or before the first with no gap, then inserted;
// opening one already open changes nothing and appends nothing. The
// payload names the period's circle, read from it once opened, which the
// guards read; a period not there once opened is refused, in
// `account.opens`' words.
const opening = (input: OpenPeriod, books: Open): Write<PeriodOpened> => ({
  op,
  request: input,
  state: async (tx) => {
    const port = books(tx)
    const { periods, by } = await port.loadPeriods()
    const s = loaded({ periods })
    if (!s.periods.has(input.month)) {
      const next = evolved(s, op, { month: input.month }, by)
      judged(op, perioded(next, input.month, by))
      await port.appendPeriod(next.periods.get(input.month)!, null)
    }
    const circle = await port.circle('period', input.month)
    if (!circle) {
      throw refusal(`no period ${input.month}`)
    }
    return { month: input.month, circle }
  },
  payload: (v) => ({ ...v }),
})

// Opens months, a call of openings, whole or not: each loads the
// periods the items before it opened, so a call opens months in order.
export async function openPeriod(items: readonly OpenPeriod[], deps: Deps, books: Open, o: { atomic?: boolean } = {}): Promise<Called<PeriodOpened>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => opening(i, books)))
}
