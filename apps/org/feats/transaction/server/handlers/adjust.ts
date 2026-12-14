import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Adjust, Posted } from '../../shared/models/transaction.ts'
import type { OpenEntries } from '../ports/index.ts'
import { committed, record } from './record.ts'

const op = 'transaction:transaction:adjust' satisfies keyof typeof actions

export const adjusting = (input: Adjust, open: OpenEntries): Write<Posted> => ({
  op,
  request: input,
  state: (tx) => record(tx, input.entry, input.corrects, open, op),
  payload: (posted) => ({ ...committed(posted, input.entry), corrects: input.corrects, base: input.base }),
})

// Posts correcting entries, a call of them whole or not, each ordered on
// its base: `transaction.corrects` refuses one if the corrected entry was
// corrected since the base it read.
export async function adjust(items: readonly Adjust[], deps: Deps, open: OpenEntries, o: { atomic?: boolean } = {}): Promise<Called<Posted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => adjusting(i, open)))
}
