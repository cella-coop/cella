import { atomic, call, personal, whole, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Approve, Approved } from '../../shared/models/distribution.ts'
import type { Loaded, Made, Open } from '../ports/index.ts'
import { appended, decided, holding, loading, stays } from './distribution.ts'

const op = 'returns:distribution:approve' satisfies keyof typeof actions

// Approves a year's split on the verdict date, citing the assembly's
// motion: loaded as its reader, before the write's transaction, none and
// one they cannot read refused alike, and one approved or distributed refused at
// the load; evolved by the approval; judged by returns' rules, a year not
// over among what they refuse; and appended only where it is still
// unapproved and undistributed, its surplus and shares as loaded, so its
// parts divide the split it judged. In the same write it makes the
// workers' parts, as the division each basis's graft registers answers
// them (`returns.divide`), which its payload keeps and evolve makes from
// it on replay. The guards decide again: `returns.splits` the split and
// the law's floors, `returns.divides` the parts against the terms, each
// basis's graft its own parts, account-returns's that the year is
// closed, returns-transaction's the legal reserve, motion-returns's that
// the motion approves this split, and membership-motion's that it
// passed. It reaches the database only through the Returns port. Each is
// one item's write, which `approve` calls.
const approving = (input: Approve, open: Open): Write<Approved, Loaded> => {
  // The parts it made, which its payload keeps for its fold.
  let parts: Made[] = []
  return {
    op,
    request: input,
    load: loading(input.distribution, open),
    state: async (tx, _, held) => {
      const port = open(tx)
      const { base, by } = await port.by()
      const d = held.distribution
      stays(d)
      const next = decided(op, holding(held), { distribution: d.id }, d.id, base, by)
      await appended(port, next, d.id, held, false)
      parts = await port.divide(d.id)
      return { ...input, approved: next.distributions.get(d.id)!.approved!, currency: d.currency }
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
  }
}

// Approves years' splits, a call of approvals, whole or not.
export async function approve(items: readonly Approve[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Approved>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => approving(i, open)))
}
