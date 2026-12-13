import type { Outcome } from '@cella/org-actions'
import { whole, personal, refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import type { Spread, Spreading } from '../../shared/models/plan.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:capital:spread' satisfies keyof typeof actions

// An associate spreads what they owe on their subscription over monthly
// instalments from their pay, each what is owed divided by them, rounded
// up to the cent, from the verdict date on; spreading again replaces the
// plan, which counts the instalments their pay withheld before it.
// `account_membership_payslip_transaction.spreads` decides: their own,
// something owed, and no more instalments than the statutes allow less
// those withheld already. Each run's payment then withholds an
// instalment, in its own write, until the plan's count is withheld.
// It writes its own plan alone, so the payload names the circle of the
// capital account the instalments pay into, their subscription's, read
// from it, which the guards read. A member with no subscription is
// refused before, in `spreads`' words.
export async function spread(input: Spread, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Spreading>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const plans = open(tx)
      const owed = await plans.owed(input.member, input.instalments)
      const { currency, circle } = owed
      if (!circle) {
        throw refusal('the member owes nothing on a subscription')
      }
      const each = whole(owed.each, true)
      if (each !== null && input.instalments > 0) {
        await plans.spread(input.member, input.instalments, each, currency)
      }
      return { member: input.member, instalments: input.instalments, currency, each: each ?? 0, circle }
    },
    // Each instalment is what the member owes: the log keeps its commitment.
    payload: (v) => ({ ...v, each: personal('account_membership_payslip_transaction.plan.each', v.member, v.each) }),
  })
}
