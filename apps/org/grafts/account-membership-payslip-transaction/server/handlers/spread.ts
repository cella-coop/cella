import { atomic, call, whole, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '@cella/org-account/models'
import { words } from '@cella/org-models'
import type { Spread, Spreading } from '../../shared/models/plan.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { unowed } from '../../shared/models/rules.ts'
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
// refused before, in `spreads`' words. The member's plan and what their
// pay withheld, loaded as evolve holds them, evolve by the command read
// as its domain event, `spread`, by the actor on the verdict date, and
// the plan evolve made is appended, replacing the one before. One item's
// write.
export function spreading(input: Spread, open: Open): Write<Spreading> {
  return {
    op,
    request: input,
    state: async (tx) => {
      const plans = open(tx)
      const owed = await plans.owed(input.member, input.instalments)
      const { currency, circle } = owed
      if (!circle) {
        const { reason, fix } = words(unowed, {})
        throw refusal(reason, fix)
      }
      const each = whole(owed.each, true)
      if (each !== null && input.instalments > 0) {
        const { theirs, by } = await plans.load(input.member)
        const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { member: input.member, instalments: input.instalments, currency }, v: versions }, currency)!
        await plans.appendPlan(evolve(theirs, e, currency).plans.get(input.member)!, each)
      }
      return { member: input.member, instalments: input.instalments, currency, each: each ?? 0, circle }
    },
    // Each instalment is what the member owes: the log keeps its commitment.
    payload: (v) => ({ ...v, each: personal('account_membership_payslip_transaction.plan.each', v.member, v.each) }),
  }
}

// Members spread what they owe, each member's plan standing alone, as the
// account feat's label declares.
export async function spread(items: readonly Spread[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Spreading>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => spreading(i, open)))
}
