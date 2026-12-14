import { whole, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Distribute, Distributed } from '../../shared/models/distribution.ts'
import type { Open } from '../ports/index.ts'

const op = 'returns:distribution:distribute' satisfies keyof typeof actions

// Distributes an approved split on the verdict date, citing the motion
// that approved it. The feat alone cannot post it, so its only handler is
// the returns-transaction graft's, which wraps this spec with the entry
// and runs it after the approval; `returns.distributes` decides that it
// was approved, motion-returns's that the motion approved it, and the
// graft that posts its lines. It reaches the database only through the
// Returns port.
export const distributing = (input: Distribute, open: Open): Write<Distributed> => ({
  op,
  request: input,
  state: async (tx) => {
    const d = await open(tx).distribute(input.distribution)
    return { ...input, distributed: d?.distributed ?? '', year: d?.year ?? 0, surplus: whole(d?.surplus ?? 0), currency: d?.currency ?? '' }
  },
  payload: (v) => ({ ...v }),
})
