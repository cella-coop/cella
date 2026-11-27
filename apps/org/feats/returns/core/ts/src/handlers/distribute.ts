import { whole, type Write } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { Distribute, Distributed } from '../models/distribution.ts'

const op = 'returns:distribution:distribute' satisfies keyof typeof actions

// Distributes an approved split on the verdict date, citing the motion
// that approved it. The feat alone cannot post it, so its only handler is
// the returns-transaction graft's, which wraps this spec with the entry
// and runs it after the approval; `returns.distributes` decides that it
// was approved, motion-returns's that the motion approved it, and the
// graft that posts its lines.
export const distributing = (input: Distribute): Write<Distributed> => ({
  op,
  request: input,
  state: async (tx) => {
    const { rows } = await tx.query<{ distributed: string; year: number; surplus: string; currency: string }>(
      `UPDATE returns.distribution SET distributed = cella.verdict_date() WHERE id = $1
       RETURNING to_char(distributed, 'YYYY-MM-DD') AS distributed, year, cella.minor(surplus) AS surplus, currency`,
      [input.distribution],
    )
    const d = rows[0]
    return { ...input, distributed: d?.distributed ?? '', year: d?.year ?? 0, surplus: whole(d?.surplus ?? 0), currency: d?.currency ?? '' }
  },
  payload: (v) => ({ ...v }),
})
