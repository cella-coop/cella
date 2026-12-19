import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Entry, Posted } from '../../shared/models/transaction.ts'
import type { OpenEntries } from '../ports/index.ts'
import { committed, record } from './record.ts'

const op = 'transaction:transaction:post' satisfies keyof typeof actions

export const posting = (input: Entry, open: OpenEntries): Write<Posted> => ({
  op,
  request: input,
  state: (tx) => record(tx, input, undefined, open, op),
  payload: (posted) => committed(posted, input),
})

// Posts balanced entries, a call of postings, whole unless its caller asks
// each alone (`atomic: false`). Confluent: an entry's balance is checked on
// the entry alone and sums of entries commute. At rung 1 an entry is still
// refused when it does not balance or is dated in a closed period; at rung
// 2 a late post is re-dated.
export async function post(items: readonly Entry[], deps: Deps, open: OpenEntries, o: { atomic?: boolean } = {}): Promise<Called<Posted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => posting(i, open)))
}
