import type { Outcome } from '@cella/org-actions'
import { personal, whole, write, type Deps } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { Approve, Approved } from '../models/distribution.ts'

const op = 'returns:distribution:approve' satisfies keyof typeof actions

// Approves a year's split on the verdict date, citing the assembly's
// motion; in the same write it makes the workers' parts, as the division
// each basis's graft registers answers them (`returns.divide`). The
// guards decide: `returns.splits` the split and the
// law's floors, `returns.divides` the parts against the terms, each
// basis's graft its own parts, account-returns's that the year is
// closed, returns-transaction's the legal reserve, motion-returns's
// that the motion approves this split, and membership-motion's
// that it passed.
export async function approve(input: Approve, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Approved>> {
  // The parts it made, which its payload keeps for its fold.
  let parts: { worker: string; basis: string; quantity: string | null; paid_in: string | null; cents: string | null }[] = []
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ approved: string; currency: string }>(
        `UPDATE returns.distribution SET approved = cella.verdict_date() WHERE id = $1
         RETURNING to_char(approved, 'YYYY-MM-DD') AS approved, currency`,
        [input.distribution],
      )
      await tx.query('SELECT returns.divide($1)', [input.distribution])
      parts = (
        await tx.query<{ worker: string; basis: string; quantity: string | null; paid_in: string | null; cents: string | null }>(
          'SELECT worker, basis, quantity, paid_in, cella.minor(amount) AS cents FROM returns.part WHERE distribution = $1 ORDER BY worker, basis',
          [input.distribution],
        )
      ).rows
      return { ...input, approved: rows[0]?.approved ?? '', currency: rows[0]?.currency ?? '' }
    },
    // Each part's quantity and amount are its worker's: the log keeps
    // their commitments, and a part by pay the currency it was paid in.
    payload: (v) => ({
      ...v,
      parts: parts.map((p) => ({
        worker: p.worker,
        basis: p.basis,
        quantity: p.quantity === null ? null : personal('returns.part.quantity', p.worker, whole(p.quantity)),
        ...(p.paid_in === null ? {} : { paid_in: p.paid_in }),
        amount: p.cents === null ? null : personal('returns.part.amount', p.worker, whole(p.cents)),
      })),
    }),
  })
}
