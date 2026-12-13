import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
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

// Posts a correcting entry, ordered on its base: `transaction.corrects`
// refuses it if the corrected entry was corrected since the base it read.
export async function adjust(input: Adjust, deps: Deps, open: OpenEntries): Promise<Outcome<(typeof actions)[typeof op], Posted>> {
  return write(deps, adjusting(input, open))
}
