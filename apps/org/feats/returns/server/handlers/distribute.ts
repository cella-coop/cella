import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Distribute, Distributed } from '../../shared/models/distribution.ts'
import type { Open } from '../ports/index.ts'
import { appended, decided, holding, loaded } from './distribution.ts'

const op = 'returns:distribution:distribute' satisfies keyof typeof actions

// Distributes an approved split on the verdict date, citing the motion
// that approved it: loaded, none, one distributed and one not approved
// refused at the load in its guard's and trigger's words; evolved by the
// distribution; judged by returns' rules; and appended only where it is
// still approved and undistributed, its surplus and shares as loaded. The
// feat alone cannot post it, so the handler that posts it is the
// returns-transaction graft's, which wraps this spec with the entry and runs
// it after the approval; `returns.distributes` decides again that it was approved,
// motion-returns's that the motion approved it, and the graft that posts
// its lines. It reaches the database only through the Returns port.
// `distribute` calls it alone, the feat's own command, which
// returns-transaction's `posted` guard refuses where it is installed.
export const distributing = (input: Distribute, open: Open): Write<Distributed> => ({
  op,
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const { held, base, by } = await loaded(port, input.distribution)
    const d = held.distribution
    if (d.distributed) {
      throw refusal(`the ${d.year} surplus was distributed on ${d.distributed}`)
    }
    if (!d.approved) {
      throw refusal(`${d.id} is not approved by the assembly`)
    }
    const next = decided(op, holding(held), { distribution: d.id }, d.id, base, by)
    await appended(port, next, d.id, held, false)
    return { ...input, distributed: next.distributions.get(d.id)!.distributed!, year: d.year, surplus: d.surplus, currency: d.currency }
  },
  payload: (v) => ({ ...v }),
})

// Distributes approved splits, a call of distributions, whole or not.
export async function distribute(items: readonly Distribute[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Distributed>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => distributing(i, open)))
}
