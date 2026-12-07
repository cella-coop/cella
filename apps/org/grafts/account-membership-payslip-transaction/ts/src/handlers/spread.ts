import type { Outcome } from '@cella/org-actions'
import { whole, personal, refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import type { Spread, Spreading } from '../models/plan.ts'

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
export async function spread(input: Spread, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Spreading>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      // In the currency of the subscription it pays.
      const { rows } = await tx.query<{ each: string | null; currency: string; circle: string | null }>(
        `SELECT (SELECT (c.unpaid + $2 - 1) / $2 FROM account_membership_transaction.called c WHERE c.member = $1 AND c.unpaid > 0) AS each,
                coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
                (SELECT a.circle FROM account_membership_transaction.called c JOIN account.account a ON a.code = c.account WHERE c.member = $1) AS circle`,
        [input.member, input.instalments],
      )
      const { currency, circle } = rows[0]
      if (!circle) {
        throw refusal(`${input.member} owes nothing on a subscription`)
      }
      const each = whole(rows[0].each, true)
      if (each !== null && input.instalments > 0) {
        await tx.query(
          `INSERT INTO account_membership_payslip_transaction.plan (member, instalments, currency, each, since, prior)
           VALUES ($1, $2, $4, cella.amount($3), cella.verdict_date(),
                   (SELECT count(*) FROM account_membership_payslip_transaction.withheld w WHERE w.member = $1))
           ON CONFLICT (member) DO UPDATE SET instalments = EXCLUDED.instalments, currency = EXCLUDED.currency, each = EXCLUDED.each, since = EXCLUDED.since, prior = EXCLUDED.prior`,
          [input.member, input.instalments, each, currency],
        )
      }
      return { member: input.member, instalments: input.instalments, currency, each: each ?? 0, circle }
    },
    // Each instalment is what the member owes: the log keeps its commitment.
    payload: (v) => ({ ...v, each: personal('account_membership_payslip_transaction.plan.each', v.member, v.each) }),
  })
}
